package com.dsdms.user;

import com.dsdms.common.ApiException;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class UsernameNormalizerTest {

    private final UsernameNormalizer normalizer = new UsernameNormalizer();

    @Test
    void trimsAndLowercases() {
        assertThat(normalizer.normalize(" Admin ")).isEqualTo("admin");
    }

    @Test
    void rejectsBlankAndBadChars() {
        for (String bad : new String[] {"  ", "a b", "ab", null}) {
            assertThatThrownBy(() -> normalizer.normalize(bad))
                    .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("INVALID_USERNAME"));
        }
    }
}
