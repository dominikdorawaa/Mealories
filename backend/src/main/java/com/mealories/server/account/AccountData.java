package com.mealories.server.account;

import com.mealories.server.handler.ApiException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
class AccountData {

    static final String USED_BY_OTHERS = "account.deletion-used-by-others";

    private static final String RECIPE_USED_BY_OTHERS = """
            (EXISTS (SELECT 1 FROM user_meals m WHERE m.recipe_id = r.id AND m.user_id <> :userId)
             OR EXISTS (SELECT 1 FROM shopping_list l WHERE l.recipe_id = r.id AND l.user_id <> :userId)
             OR EXISTS (SELECT 1 FROM shopping_list_recipes l WHERE l.recipe_id = r.id AND l.user_id <> :userId)
             OR EXISTS (SELECT 1 FROM saved_recipes s WHERE s.recipe_id = r.id AND s.user_id <> :userId))
            """;

    private static final String PRODUCT_USED_BY_OTHERS = """
            (EXISTS (SELECT 1 FROM user_meals m WHERE m.product_id = p.id AND m.user_id <> :userId)
             OR EXISTS (SELECT 1 FROM user_meal_ingredients i JOIN user_meals m ON m.id = i.meal_id
                        WHERE i.product_id = p.id AND m.user_id <> :userId)
             OR EXISTS (SELECT 1 FROM shopping_list_recipe_ingredients i JOIN shopping_list_recipes l ON l.id = i.list_recipe_id
                        WHERE i.product_id = p.id AND l.user_id <> :userId)
             OR EXISTS (SELECT 1 FROM recipe_ingredients i JOIN recipes r ON r.id = i.recipe_id
                        WHERE i.product_id = p.id AND r.created_by IS DISTINCT FROM :userId)
             OR EXISTS (SELECT 1 FROM saved_products s WHERE s.product_id = p.id AND s.user_id <> :userId))
            """;

    private static final String PUBLIC_RECIPES = "r.created_by = :userId AND r.visibility = 'PUBLIC' AND (NOT r.is_archived OR "
            + RECIPE_USED_BY_OTHERS + ")";

    private static final List<String> LEAVE_PUBLIC_CONTENT_WITHOUT_AUTHOR = List.of(
            "DELETE FROM recipe_images WHERE recipe_id IN (SELECT r.id FROM recipes r WHERE " + PUBLIC_RECIPES + ")",
            "UPDATE recipes r SET created_by = NULL WHERE " + PUBLIC_RECIPES,
            """
            UPDATE products p SET created_by = NULL
            WHERE p.created_by = :userId
              AND (p.status = 'VERIFIED'
                   OR EXISTS (SELECT 1 FROM recipe_ingredients i JOIN recipes r ON r.id = i.recipe_id
                              WHERE i.product_id = p.id AND r.visibility = 'PUBLIC'
                                AND r.created_by IS DISTINCT FROM :userId))
            """);

    private static final List<String> DELETE_PRIVATE_DATA = List.of(
            "DELETE FROM user_meals WHERE user_id = :userId",
            "DELETE FROM shopping_list WHERE user_id = :userId",
            "DELETE FROM shopping_list_recipes WHERE user_id = :userId",
            "DELETE FROM user_profiles WHERE id = :userId",
            "DELETE FROM recipe_ingredients WHERE recipe_id IN (SELECT id FROM recipes WHERE created_by = :userId)",
            "DELETE FROM recipes WHERE created_by = :userId",
            "DELETE FROM products WHERE created_by = :userId",
            "DELETE FROM app_users WHERE id = :userId");

    private final JdbcClient jdbc;

    void delete(UUID userId) {
        jdbc.sql("SELECT id FROM app_users WHERE id = :userId FOR UPDATE").param("userId", userId).query(UUID.class).optional();
        run(LEAVE_PUBLIC_CONTENT_WITHOUT_AUTHOR, userId);
        requireNoPrivateContentUsedByOthers(userId);
        run(DELETE_PRIVATE_DATA, userId);
    }

    private void run(List<String> statements, UUID userId) {
        statements.forEach(statement -> jdbc.sql(statement).param("userId", userId).update());
    }

    private void requireNoPrivateContentUsedByOthers(UUID userId) {
        boolean used = jdbc.sql("SELECT EXISTS (SELECT 1 FROM recipes r WHERE r.created_by = :userId AND " + RECIPE_USED_BY_OTHERS
                        + ") OR EXISTS (SELECT 1 FROM products p WHERE p.created_by = :userId AND " + PRODUCT_USED_BY_OTHERS + ")")
                .param("userId", userId).query(Boolean.class).single();
        if (used) {
            log.error("Account {} was not deleted, other users use its private recipes or products", userId);
            throw new ApiException(HttpStatus.CONFLICT, USED_BY_OTHERS);
        }
    }
}
