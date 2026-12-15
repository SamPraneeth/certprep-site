package org.certprep.api.auth;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Pattern;
import org.certprep.api.auth.AccountRepository.AccountUser;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * Works out who owns what the caller saves or asks for. A guest browser is known by a random token in
 * an HttpOnly cookie (page scripts can't read it); only the token's SHA-256 is stored.
 */
@Component
public class OwnerResolver {

    public static final String GUEST_COOKIE = "certprep_guest";
    private static final Pattern TOKEN = Pattern.compile("^[A-Za-z0-9_-]{43}$");
    private static final SecureRandom RANDOM = new SecureRandom();

    /** The caller as they are now. Never creates a guest cookie. */
    public Owner current(HttpServletRequest req) {
        Long userId = signedInUserId();
        if (userId != null) {
            return new Owner(userId, null);
        }
        String token = guestToken(req);
        return token == null ? Owner.NOBODY : new Owner(null, hash(token));
    }

    /** The caller as owner of something new: a guest without a cookie gets one now. */
    public Owner forSaving(HttpServletRequest req, HttpServletResponse res) {
        Owner owner = current(req);
        if (owner.signedIn() || owner.guestKey() != null) {
            return owner;
        }
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        res.addHeader(HttpHeaders.SET_COOKIE, cookie(token, Duration.ofDays(365)));
        return new Owner(null, hash(token));
    }

    /** This browser's guest key, signed in or not, or null. */
    public String guestKey(HttpServletRequest req) {
        String token = guestToken(req);
        return token == null ? null : hash(token);
    }

    public void clearGuest(HttpServletResponse res) {
        res.addHeader(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO));
    }

    private static String cookie(String value, Duration maxAge) {
        return ResponseCookie.from(GUEST_COOKIE, value).httpOnly(true).sameSite("Lax").path("/api").maxAge(maxAge)
                .build().toString();
    }

    private static Long signedInUserId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getPrincipal() instanceof AccountUser user ? user.id() : null;
    }

    private static String guestToken(HttpServletRequest req) {
        if (req.getCookies() == null) {
            return null;
        }
        for (Cookie c : req.getCookies()) {
            if (GUEST_COOKIE.equals(c.getName()) && c.getValue() != null && TOKEN.matcher(c.getValue()).matches()) {
                return c.getValue();
            }
        }
        return null;
    }

    static String hash(String token) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
