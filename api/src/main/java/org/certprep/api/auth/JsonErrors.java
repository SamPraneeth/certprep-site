package org.certprep.api.auth;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import tools.jackson.databind.json.JsonMapper;

/** Errors from the security filters, in the same {"message", "code"} shape as ApiErrors. */
final class JsonErrors {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private JsonErrors() {
    }

    static void write(HttpServletResponse res, HttpStatus status, String message, String code) throws IOException {
        Map<String, String> body = new LinkedHashMap<>();
        body.put("message", message);
        body.put("code", code);
        res.setStatus(status.value());
        res.setContentType(MediaType.APPLICATION_JSON_VALUE);
        res.getWriter().write(JSON.writeValueAsString(body));
    }
}
