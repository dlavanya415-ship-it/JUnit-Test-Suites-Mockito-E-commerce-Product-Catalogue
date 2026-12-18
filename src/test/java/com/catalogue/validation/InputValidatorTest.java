package com.catalogue.validation;

import com.catalogue.config.CatalogueProperties;
import com.catalogue.domain.CatalogueSearchCriteria;
import com.catalogue.exception.InvalidSearchInputException;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InputValidatorTest {

    private final InputValidator validator = new InputValidator(CatalogueProperties.defaults());

    @Test
    void acceptsBoundaryQueryLengthAndTrimsWhitespace() {
        String exactMax = "x".repeat(100);
        InputValidator.ValidatedCriteria validated = validator.validate(
                CatalogueSearchCriteria.of("  " + exactMax + "  ", "  Electronics  ", 0, 20)
        );

        assertThat(validated.query()).hasSize(100);
        assertThat(validated.category()).isEqualTo("Electronics");
    }

    @Test
    void rejectsQueryOverMaxLength() {
        String overMax = "x".repeat(101);
        assertThatThrownBy(() -> validator.validate(CatalogueSearchCriteria.of(overMax, "", 0, 20)))
                .isInstanceOf(InvalidSearchInputException.class);
    }

    @Test
    void sanitizeForLogStripsAngleBracketsCrlfAndControlCharacters() {
        String raw = "query=<script>\r\nINFO: forged\u0007";
        String safe = InputValidator.sanitizeForLog(raw);

        assertThat(safe).doesNotContain("<", ">", "\r", "\n", "\u0007");
        assertThat(safe).isEqualTo("query=_script___INFO: forged_");
    }
}
