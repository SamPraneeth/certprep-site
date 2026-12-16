package org.certprep.api.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;
import org.certprep.api.auth.AccountRepository.AccountUser;
import org.certprep.api.web.ApiErrors.BadRequest;
import org.certprep.api.web.ApiErrors.Conflict;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Sign-up, sign-in, sign-out and "who am I". No email is sent: there is no verification or reset yet. */
@RestController
@RequestMapping("/api/auth")
class AuthController {

    static final int MIN_PASSWORD = 10;
    /** BCrypt reads only the first 72 bytes, so longer passwords are refused instead of silently cut. */
    static final int MAX_PASSWORD_BYTES = 72;
    static final String WRONG = "Email or password is wrong.";
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    /** An older page may also send moveGuestResults; it is ignored (guest mode is gone). */
    record SignUpRequest(String email, String password) {
    }

    record SignInRequest(String email, String password) {
    }

    /** owner names whose exams in progress this browser may resume: "user:<id>"; null when signed out. */
    record MeView(boolean signedIn, String email, String owner) {
    }

    private final AccountRepository accounts;
    private final PasswordEncoder encoder;
    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository contexts;
    private final ChangeSessionIdAuthenticationStrategy sessionFixation = new ChangeSessionIdAuthenticationStrategy();
    private final CsrfAuthenticationStrategy csrfRenewal;
    private final CookieCsrfTokenRepository csrfTokens;

    AuthController(AccountRepository accounts, PasswordEncoder encoder, AuthenticationManager authenticationManager,
            SecurityContextRepository contexts, CookieCsrfTokenRepository csrfTokens) {
        this.accounts = accounts;
        this.encoder = encoder;
        this.authenticationManager = authenticationManager;
        this.contexts = contexts;
        this.csrfTokens = csrfTokens;
        this.csrfRenewal = new CsrfAuthenticationStrategy(csrfTokens);
        this.csrfRenewal.setRequestHandler(new CsrfTokenRequestAttributeHandler());
    }

    /** Also sets the XSRF-TOKEN cookie the web app needs for its first POST. */
    @GetMapping("/me")
    MeView me(Authentication auth, CsrfToken csrf) {
        csrf.getToken();
        return view(auth);
    }

    @PostMapping("/sign-up")
    ResponseEntity<MeView> signUp(@RequestBody SignUpRequest body, HttpServletRequest req, HttpServletResponse res) {
        String email = normalise(body.email());
        if (email.length() > 254 || !EMAIL.matcher(email).matches()) {
            throw new BadRequest("Enter a valid email address.", "bad-email");
        }
        String password = body.password() == null ? "" : body.password();
        if (password.codePointCount(0, password.length()) < MIN_PASSWORD) {
            throw new BadRequest("Use a password of at least " + MIN_PASSWORD + " characters.", "bad-password");
        }
        if (tooLong(password)) {
            throw new BadRequest("That password is too long. Use at most " + MAX_PASSWORD_BYTES
                    + " bytes (fewer characters if it has accents or emoji).", "bad-password");
        }
        try {
            accounts.create(email, encoder.encode(password));
        } catch (DuplicateKeyException e) {
            throw new Conflict("An account with this email already exists. Sign in instead.", "email-taken");
        }
        Authentication auth = signIn(email, password, req, res);
        return ResponseEntity.status(HttpStatus.CREATED).body(view(auth));
    }

    @PostMapping("/sign-in")
    ResponseEntity<?> signIn(@RequestBody SignInRequest body, HttpServletRequest req, HttpServletResponse res) {
        String password = body.password() == null ? "" : body.password();
        if (tooLong(password)) {
            return wrong();
        }
        try {
            return ResponseEntity.ok(view(signIn(normalise(body.email()), password, req, res)));
        } catch (AuthenticationException e) {
            return wrong();
        }
    }

    /** Also replaces the CSRF token, so a token read while signed in is no good afterwards. */
    @PostMapping("/sign-out")
    ResponseEntity<Void> signOut(HttpServletRequest req, HttpServletResponse res) {
        HttpSession session = req.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        csrfTokens.saveToken(null, req, res);
        csrfTokens.saveToken(csrfTokens.generateToken(req), req, res);
        return ResponseEntity.noContent().build();
    }

    private Authentication signIn(String email, String password, HttpServletRequest req, HttpServletResponse res) {
        Authentication auth = authenticationManager.authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(email, password));
        if (req.getSession(false) != null) {
            sessionFixation.onAuthentication(auth, req, res);
        }
        csrfRenewal.onAuthentication(auth, req, res);
        ((CsrfToken) req.getAttribute(CsrfToken.class.getName())).getToken();
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, req, res);
        return auth;
    }

    private static MeView view(Authentication auth) {
        if (auth != null && auth.getPrincipal() instanceof AccountUser user) {
            return new MeView(true, user.getUsername(), "user:" + user.id());
        }
        return new MeView(false, null, null);
    }

    private static ResponseEntity<?> wrong() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(java.util.Map.of("message", WRONG, "code", "wrong-credentials"));
    }

    private static boolean tooLong(String password) {
        return password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES;
    }

    static String normalise(String email) {
        // NFC first, so "é" typed as one character or as e + accent is the same email.
        return email == null ? "" : Normalizer.normalize(email.strip(), Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
    }
}
