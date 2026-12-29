package com.mealories.server.account;

import com.mealories.server.user.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/account")
@RequiredArgsConstructor
public class AccountController {

    private final AccountDeletion accountDeletion;
    private final UserService userService;

    @PutMapping("/language")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void saveLanguage(Authentication auth, @RequestBody AppLanguageRequest request) {
        userService.saveLanguage(auth.getName(), request.language());
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(Authentication auth) {
        accountDeletion.delete(auth.getName());
    }
}
