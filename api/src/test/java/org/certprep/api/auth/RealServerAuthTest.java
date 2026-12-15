package org.certprep.api.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.CookieManager;
import java.net.HttpCookie;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;

/**
 * The cookie round trip the web app relies on, over real HTTP: the XSRF-TOKEN cookie from /me,
 * sent back as the X-XSRF-TOKEN header, a new session id at sign-in and a new CSRF token after it.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class RealServerAuthTest {

    @LocalServerPort
    int port;

    private final CookieManager cookies = new CookieManager();
    private final HttpClient http = HttpClient.newBuilder().cookieHandler(cookies).build();

    private HttpResponse<String> call(String method, String path, String json, String xsrf) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path));
        if (xsrf != null) {
            b.header("X-XSRF-TOKEN", xsrf);
        }
        if (json != null) {
            b.header("Content-Type", "application/json").method(method, HttpRequest.BodyPublishers.ofString(json));
        } else {
            b.method(method, HttpRequest.BodyPublishers.noBody());
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private String cookie(String name) {
        return cookies.getCookieStore().getCookies().stream().filter(c -> c.getName().equals(name))
                .map(HttpCookie::getValue).findFirst().orElse(null);
    }

    @Test
    void signUpThenPostWithTheRenewedToken() throws Exception {
        String email = AuthTest.newEmail();
        String body = "{\"email\":\"" + email + "\",\"password\":\"" + AuthTest.PASSWORD + "\"}";

        assertThat(call("GET", "/api/auth/me", null, null).statusCode()).isEqualTo(200);
        String firstToken = cookie("XSRF-TOKEN");
        assertThat(firstToken).isNotBlank();

        assertThat(call("POST", "/api/auth/sign-up", body, null).statusCode()).as("no token").isEqualTo(403);

        // A session that exists before sign-in (as a guest) gets a new id at sign-in.
        HttpResponse<String> up = call("POST", "/api/auth/sign-up", body, firstToken);
        assertThat(up.statusCode()).isEqualTo(201);
        String session = cookie("JSESSIONID");
        String renewed = cookie("XSRF-TOKEN");
        assertThat(session).isNotBlank();
        assertThat(renewed).isNotBlank().isNotEqualTo(firstToken);
        assertThat(up.headers().allValues("Set-Cookie")).anySatisfy(c -> assertThat(c).startsWith("JSESSIONID=")
                .containsIgnoringCase("HttpOnly"));

        assertThat(call("POST", "/api/auth/sign-out", null, firstToken).statusCode()).as("old token").isEqualTo(403);

        HttpResponse<String> signIn = call("POST", "/api/auth/sign-in", body, renewed);
        assertThat(signIn.statusCode()).isEqualTo(200);
        assertThat(cookie("JSESSIONID")).as("session id changes at sign-in").isNotEqualTo(session);
        assertThat(call("GET", "/api/auth/me", null, null).body()).contains("\"signedIn\":true");

        assertThat(call("POST", "/api/auth/sign-out", null, cookie("XSRF-TOKEN")).statusCode()).isEqualTo(204);
        assertThat(call("GET", "/api/auth/me", null, null).body()).contains("\"signedIn\":false");
    }

    @Test
    void signOutIssuesAFreshCsrfToken() throws Exception {
        String body = "{\"email\":\"" + AuthTest.newEmail() + "\",\"password\":\"" + AuthTest.PASSWORD + "\"}";
        call("GET", "/api/auth/me", null, null);
        assertThat(call("POST", "/api/auth/sign-up", body, cookie("XSRF-TOKEN")).statusCode()).isEqualTo(201);
        String signedInToken = cookie("XSRF-TOKEN");

        assertThat(call("POST", "/api/auth/sign-out", null, signedInToken).statusCode()).isEqualTo(204);
        String fresh = cookie("XSRF-TOKEN");
        assertThat(fresh).isNotBlank().isNotEqualTo(signedInToken);

        assertThat(call("POST", "/api/auth/sign-in", body, signedInToken).statusCode()).as("old token").isEqualTo(403);
        assertThat(call("POST", "/api/auth/sign-in", body, fresh).statusCode()).isEqualTo(200);
    }
}
