package com.mealories.server.auth;

import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class DeletedClerkUsers {

    static final Duration TOKEN_LIFETIME = Duration.ofMinutes(10);

    private final Map<String, Instant> blockedUntil = new ConcurrentHashMap<>();

    public void block(String clerkUserId) {
        Instant now = Instant.now();
        blockedUntil.values().removeIf(now::isAfter);
        blockedUntil.put(clerkUserId, now.plus(TOKEN_LIFETIME));
    }

    public void unblock(String clerkUserId) {
        blockedUntil.remove(clerkUserId);
    }

    boolean contains(String clerkUserId) {
        return blockedUntil.containsKey(clerkUserId);
    }
}
