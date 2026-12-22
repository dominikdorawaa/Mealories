package com.mealories.server.account;

import com.mealories.server.auth.ClerkUsers;
import com.mealories.server.auth.DeletedClerkUsers;
import com.mealories.server.recipe.RecipeImageStorage;
import com.mealories.server.recipe.RecipeRepository;
import com.mealories.server.user.User;
import com.mealories.server.user.UserService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClientException;

import java.time.Duration;
import java.util.UUID;

@Slf4j
@Service
public class AccountDeletion {

    private static final int PHOTO_REMOVAL_ATTEMPTS = 3;

    private final UserService userService;
    private final AccountData accountData;
    private final ClerkUsers clerkUsers;
    private final DeletedClerkUsers deletedClerkUsers;
    private final RecipeImageStorage imageStorage;
    private final RecipeRepository recipeRepository;
    private final TransactionTemplate transactionTemplate;
    private final Duration photoRemovalPause;

    public AccountDeletion(UserService userService, AccountData accountData, ClerkUsers clerkUsers,
                           DeletedClerkUsers deletedClerkUsers, RecipeImageStorage imageStorage,
                           RecipeRepository recipeRepository, TransactionTemplate transactionTemplate,
                           @Value("${account.photo-removal-pause:10s}") Duration photoRemovalPause) {
        this.userService = userService;
        this.accountData = accountData;
        this.clerkUsers = clerkUsers;
        this.deletedClerkUsers = deletedClerkUsers;
        this.imageStorage = imageStorage;
        this.recipeRepository = recipeRepository;
        this.transactionTemplate = transactionTemplate;
        this.photoRemovalPause = photoRemovalPause;
    }

    public void delete(String email) {
        User user = userService.requireUser(email);
        UUID userId = user.getId();
        String clerkUserId = user.getClerkUserId();
        deletedClerkUsers.block(clerkUserId);
        try {
            transactionTemplate.executeWithoutResult(status -> {
                accountData.delete(userId);
                clerkUsers.delete(clerkUserId);
            });
        } catch (RuntimeException exception) {
            deletedClerkUsers.unblock(clerkUserId);
            throw exception;
        }
        Thread.startVirtualThread(() -> removePhotos(userId));
    }

    private void removePhotos(UUID userId) {
        for (int attempt = 1; attempt <= PHOTO_REMOVAL_ATTEMPTS; attempt++) {
            try {
                imageStorage.deleteAll(userId, recipeRepository::isImageUsed);
                return;
            } catch (RestClientException exception) {
                log.warn("Removing photos of a deleted account failed: {}", exception.getMessage());
                pause();
            }
        }
        log.error("Photos of a deleted account were not removed, delete the folder {} by hand", userId);
    }

    private void pause() {
        try {
            Thread.sleep(photoRemovalPause);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        }
    }
}
