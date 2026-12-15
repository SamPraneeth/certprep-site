package org.certprep.api.web;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/** Turns errors into a small JSON body: {"message": "..."}. */
@RestControllerAdvice
public class ApiErrors {

    private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);

    public static class NotFound extends RuntimeException {
        public NotFound(String message) {
            super(message);
        }
    }

    public static class BadRequest extends RuntimeException {
        private final String code;

        public BadRequest(String message) {
            this(message, null);
        }

        /** code lets the web app tell this error apart without reading the message, e.g. "stale-questions". */
        public BadRequest(String message, String code) {
            super(message);
            this.code = code;
        }
    }

    /** The request is fine but the thing it acts on doesn't allow it now, e.g. a retired exam. */
    public static class Conflict extends RuntimeException {
        private final String code;

        public Conflict(String message, String code) {
            super(message);
            this.code = code;
        }
    }

    /** The web app expected a signed-in session and there is none (the API restarted or the session ran out). */
    public static class SignedOut extends RuntimeException {
        public SignedOut(String message) {
            super(message);
        }
    }

    @ExceptionHandler(SignedOut.class)
    ResponseEntity<Map<String, String>> signedOut(SignedOut e) {
        return body(HttpStatus.UNAUTHORIZED, e.getMessage(), "signed-out");
    }

    @ExceptionHandler(NotFound.class)
    ResponseEntity<Map<String, String>> notFound(NotFound e) {
        return body(HttpStatus.NOT_FOUND, e.getMessage());
    }

    @ExceptionHandler(BadRequest.class)
    ResponseEntity<Map<String, String>> badRequest(BadRequest e) {
        return body(HttpStatus.BAD_REQUEST, e.getMessage(), e.code);
    }

    @ExceptionHandler(Conflict.class)
    ResponseEntity<Map<String, String>> conflict(Conflict e) {
        return body(HttpStatus.CONFLICT, e.getMessage(), e.code);
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HandlerMethodValidationException.class,
            HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    ResponseEntity<Map<String, String>> invalid(Exception e) {
        log.debug("Invalid request", e);
        return body(HttpStatus.BAD_REQUEST, "The request is not valid.");
    }

    private static ResponseEntity<Map<String, String>> body(HttpStatus status, String message) {
        return body(status, message, null);
    }

    private static ResponseEntity<Map<String, String>> body(HttpStatus status, String message, String code) {
        String text = message == null ? status.getReasonPhrase() : message;
        return ResponseEntity.status(status).body(code == null ? Map.of("message", text)
                : Map.of("message", text, "code", code));
    }
}
