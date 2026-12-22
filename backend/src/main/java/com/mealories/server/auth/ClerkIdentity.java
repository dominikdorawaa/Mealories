package com.mealories.server.auth;

import java.time.Instant;

public record ClerkIdentity(String userId, String email, boolean emailVerified, Instant issuedAt) {

    boolean hasVerifiedEmail() {
        return emailVerified && email != null && !email.isBlank();
    }
}
