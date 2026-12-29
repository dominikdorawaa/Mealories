package com.mealories.server.user;

import com.mealories.server.config.LocaleConfig;
import com.mealories.server.handler.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UserService {

    static final String UNSUPPORTED_LANGUAGE = "account.unsupported-language";

    private final UserRepository userRepository;

    public User requireUser(String email) {
        if (email == null) {
            throw new AuthenticationCredentialsNotFoundException("Authentication required");
        }
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }

    public void saveLanguage(String email, String language) {
        boolean supported = LocaleConfig.SUPPORTED_LOCALES.stream()
                .anyMatch(locale -> locale.getLanguage().equals(language));
        if (!supported) {
            throw new ApiException(HttpStatus.BAD_REQUEST, UNSUPPORTED_LANGUAGE);
        }
        User user = requireUser(email);
        user.setLanguage(language);
        userRepository.save(user);
    }

    public UUID findUserId(String email) {
        if (email == null) {
            return null;
        }
        return userRepository.findByEmail(email).map(User::getId).orElse(null);
    }
}
