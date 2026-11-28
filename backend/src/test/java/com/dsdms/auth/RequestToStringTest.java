package com.dsdms.auth;

import com.dsdms.auth.dto.ChangePasswordRequest;
import com.dsdms.auth.dto.LoginRequest;
import com.dsdms.user.Role;
import com.dsdms.user.dto.CreateUserRequest;
import com.dsdms.user.dto.ResetPasswordRequest;
import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class RequestToStringTest {

    @Test
    void requestRecordsNeverPrintPasswords() {
        assertThat(new LoginRequest("alice", "Secret-Value-1").toString())
                .contains("alice").doesNotContain("Secret-Value-1");
        assertThat(new ChangePasswordRequest("Old-Secret-1", "New-Secret-2").toString())
                .doesNotContain("Old-Secret-1").doesNotContain("New-Secret-2");
        assertThat(new CreateUserRequest("bob", "Bob", Set.of(Role.SALES), "Init-Secret-3").toString())
                .contains("bob").doesNotContain("Init-Secret-3");
        assertThat(new ResetPasswordRequest("Reset-Secret-4").toString()).doesNotContain("Reset-Secret-4");
    }
}
