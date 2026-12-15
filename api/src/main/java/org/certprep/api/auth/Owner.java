package org.certprep.api.auth;

/**
 * Who is calling: a signed-in account (userId), a guest browser (guestKey, the SHA-256 hex of its
 * certprep_guest cookie), or neither (a guest that hasn't saved anything yet).
 */
public record Owner(Long userId, String guestKey) {

    public static final Owner NOBODY = new Owner(null, null);

    public boolean signedIn() {
        return userId != null;
    }
}
