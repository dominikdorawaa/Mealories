package com.mealories.server.auth;

import com.mealories.server.user.User;
import com.mealories.server.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class ClerkAccountService {

    private final UserRepository userRepository;
    private final TransactionTemplate transactionTemplate;
    private final DeletedClerkUsers deletedClerkUsers;

    public Optional<User> resolve(ClerkIdentity identity, String deviceLanguage) {
        Optional<User> linked = userRepository.findByClerkUserId(identity.userId());
        if (linked.isPresent()) {
            return linked.map(user -> withCurrentEmail(user, identity));
        }
        if (deletedClerkUsers.contains(identity.userId()) || !identity.hasVerifiedEmail()) {
            return Optional.empty();
        }
        try {
            return transactionTemplate.execute(status -> linkOrCreate(identity, deviceLanguage));
        } catch (DataIntegrityViolationException e) {
            return userRepository.findByClerkUserId(identity.userId());
        }
    }

    private User withCurrentEmail(User user, ClerkIdentity identity) {
        if (!hasNewerEmail(user, identity)) {
            return user;
        }
        String email = identity.email().trim();
        boolean taken = userRepository.findAllByEmailIgnoreCase(email).stream()
                .anyMatch(other -> !other.getId().equals(user.getId()));
        if (taken) {
            log.warn("Account {} keeps its email, another account uses the new one", user.getId());
            return user;
        }
        user.setEmail(email);
        user.setEmailChangedAt(issuedAt(identity));
        return userRepository.saveAndFlush(user);
    }

    private static boolean hasNewerEmail(User user, ClerkIdentity identity) {
        return identity.hasVerifiedEmail()
                && !identity.email().trim().equalsIgnoreCase(user.getEmail())
                && identity.issuedAt() != null
                && (user.getEmailChangedAt() == null || issuedAt(identity).isAfter(user.getEmailChangedAt()));
    }

    private static OffsetDateTime issuedAt(ClerkIdentity identity) {
        return identity.issuedAt().atOffset(ZoneOffset.UTC);
    }

    private Optional<User> linkOrCreate(ClerkIdentity identity, String deviceLanguage) {
        List<User> matches = userRepository.findAllByEmailIgnoreCase(identity.email().trim());
        if (matches.size() > 1) {
            return Optional.empty();
        }
        if (matches.size() == 1) {
            User existing = matches.getFirst();
            if (existing.getClerkUserId() != null) {
                return Optional.empty();
            }
            existing.setClerkUserId(identity.userId());
            return Optional.of(userRepository.saveAndFlush(existing));
        }
        User created = new User();
        created.setEmail(identity.email().trim());
        created.setClerkUserId(identity.userId());
        created.setLanguage(deviceLanguage);
        return Optional.of(userRepository.saveAndFlush(created));
    }
}
