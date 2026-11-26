package com.dsdms.user;

import com.dsdms.common.ApiException;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PasswordPolicyTest {

    private final PasswordPolicy policy = new PasswordPolicy();

    private void assertWeak(String username, String password, String detailPart) {
        assertThatThrownBy(() -> policy.check(username, password))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.code()).isEqualTo("WEAK_PASSWORD");
                    assertThat(e.getMessage()).contains(detailPart);
                });
    }

    @Test
    void rejectsShortPassword() {
        assertWeak("bob", "short7!", "at least 8");
    }

    @Test
    void rejectsCommonPasswordsCaseInsensitively() {
        assertWeak("bob", "password1", "too common");
        assertWeak("bob", "12345678", "too common");
        assertWeak("bob", "PASSWORD1", "too common");
    }

    @Test
    void rejectsPasswordEqualToUsernameCaseInsensitively() {
        assertWeak("alice123", "alice123", "same as the username");
        assertWeak("alice123", "ALICE123", "same as the username");
    }

    @Test
    void acceptsStrongPassword() {
        assertThatCode(() -> policy.check("bob", "Diesel-Truck-42")).doesNotThrowAnyException();
    }

    @Test
    void capsLengthAt72Bytes() {
        assertWeak("bob", "x".repeat(73), "at most 72");
        assertWeak("bob", "é".repeat(37), "at most 72");
        assertThatCode(() -> policy.check("bob", "Zq-".repeat(24))).doesNotThrowAnyException();
    }
}
