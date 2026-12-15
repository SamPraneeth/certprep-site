package org.certprep.api.attempt;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * A finished attempt sent by the browser. mode "exam" needs setId; mode "practice" needs domainId.
 * The browser only says which choices were picked; the server works out the score.
 */
public record AttemptRequest(
        @NotBlank String examId,
        @NotBlank String mode,
        String setId,
        String domainId,
        @NotNull @Min(0) @Max(86_400) Integer seconds,
        Boolean timeUp,
        @NotNull @Size(max = 300) List<@Valid Answer> answers,
        Boolean forAccount) {

    /** True when the web app thinks it is signed in, so a save after the session ended isn't filed as a guest's. */
    public boolean isForAccount() {
        return Boolean.TRUE.equals(forAccount);
    }

    public boolean isTimeUp() {
        return Boolean.TRUE.equals(timeUp);
    }

    public record Answer(@NotBlank String questionId, @Size(max = 8) List<String> choiceIds, Boolean flagged) {
        public List<String> chosen() {
            return choiceIds == null ? List.of() : choiceIds;
        }

        public boolean isFlagged() {
            return Boolean.TRUE.equals(flagged);
        }
    }
}
