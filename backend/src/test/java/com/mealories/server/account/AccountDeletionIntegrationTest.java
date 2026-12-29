package com.mealories.server.account;

import com.mealories.server.TestcontainersConfiguration;
import com.mealories.server.auth.ClerkTokens;
import com.mealories.server.auth.ClerkUsers;
import com.mealories.server.handler.ApiException;
import com.mealories.server.recipe.RecipeImageStorage;
import com.mealories.server.user.User;
import com.mealories.server.user.UserRepository;
import com.mealories.server.user.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.web.client.ResourceAccessException;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Predicate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "account.photo-removal-pause=1ms")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AccountDeletionIntegrationTest {

    private static final String USER_COLUMNS = """
            select table_name, column_name from information_schema.columns
            where table_schema = 'public' and column_name in ('user_id', 'created_by')
            """;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private ClerkUsers clerkUsers;

    @MockitoBean
    private RecipeImageStorage storage;

    private User leaver;
    private User neighbour;

    @BeforeEach
    void createUsers() {
        leaver = saveUser(UserRole.USER);
        neighbour = saveUser(UserRole.USER);
    }

    private User saveUser(UserRole role) {
        User user = new User();
        user.setEmail("deletion-" + UUID.randomUUID() + "@example.com");
        user.setRole(role);
        user.setLanguage("en");
        return userRepository.save(user);
    }

    private static String clerkId(User user) {
        return "user_test_" + user.getId();
    }

    private ResultActions send(String method, String path, String body, User user) throws Exception {
        var request = request(HttpMethod.valueOf(method), path)
                .header(HttpHeaders.ACCEPT_LANGUAGE, "en")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + ClerkTokens.forUser(user));
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }

    private ResultActions deleteAccount(User user) throws Exception {
        return send("DELETE", "/api/account", null, user);
    }

    private String create(String path, String body, User user) throws Exception {
        return objectMapper.readTree(send("POST", path, body, user).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).get("id").asString();
    }

    private String createProduct(User user) throws Exception {
        return create("/api/products", "{\"name\":\"Oats\",\"unit\":\"100g\",\"kcal\":101,\"protein\":5,\"fat\":5,\"carbs\":9}", user);
    }

    private String createRecipe(User user, String productId) throws Exception {
        return create("/api/recipes", "{\"name\":\"Porridge\",\"portions\":1,\"steps\":[],"
                + "\"images\":[{\"url\":\"https://cdn.example.com/" + UUID.randomUUID() + ".jpg\"}],"
                + "\"ingredients\":[{\"name\":\"Oats\",\"amount\":50,\"unit\":\"g\",\"product\":{\"id\":\"" + productId + "\"}}]}", user);
    }

    private void publish(String recipeId) {
        jdbc.update("update recipes set visibility = 'PUBLIC' where id = ?::uuid", recipeId);
    }

    private String planRecipe(User user, String recipeId) throws Exception {
        return create("/api/meals", "{\"meal_date\":\"2026-12-22\",\"meal_type\":\"lunch\",\"portions_consumed\":1,"
                + "\"recipe\":{\"id\":\"" + recipeId + "\"}}", user);
    }

    private void fillAccount(User user) throws Exception {
        String productId = createProduct(user);
        String recipeId = createRecipe(user, productId);
        planRecipe(user, recipeId);
        create("/api/meals", "{\"meal_date\":\"2026-12-22\",\"meal_type\":\"lunch\",\"portions_consumed\":100,"
                + "\"product\":{\"id\":\"" + productId + "\"}}", user);
        create("/api/shopping-list/recipes", "{\"recipe\":{\"id\":\"" + recipeId + "\"},\"portions\":1}", user);
        create("/api/shopping-list", "{\"ingredient_name\":\"Milk\"}", user);
        send("POST", "/api/recipes/" + recipeId + "/saved", null, user).andExpect(status().is2xxSuccessful());
        send("POST", "/api/products/" + productId + "/saved", null, user).andExpect(status().is2xxSuccessful());
        UUID id = user.getId();
        UUID attempt = UUID.randomUUID();
        jdbc.update("insert into user_profiles (id, display_name, weight) values (?, 'Alice', 70) on conflict (id) do nothing", id);
        jdbc.update("insert into shopping_departments (id, user_id, name, created_at) values (gen_random_uuid(), ?, 'Bakery', now())", id);
        jdbc.update("insert into shopping_department_assignments (id, user_id, product_name, department) values (gen_random_uuid(), ?, 'milk', 'dairy')", id);
        jdbc.update("insert into shopping_history (id, user_id, name, name_key, times_added, last_added_at) values (gen_random_uuid(), ?, 'Tea', 'tea', 1, now())", id);
        jdbc.update("insert into recipe_import_attempts (id, user_id, status, created_at) values (?, ?, 'SUCCEEDED', now())", attempt, id);
        jdbc.update("insert into recipe_imports (id, user_id, attempt_id, status, language, created_at) values (gen_random_uuid(), ?, ?, 'READY', 'en', now())", id, attempt);
        jdbc.update("insert into push_subscriptions (id, user_id, endpoint, p256dh, auth, updated_at) values (gen_random_uuid(), ?, ?, 'key', 'auth', now())",
                id, "https://push.example.com/" + id);
        jdbc.update("insert into user_meal_ingredients (id, meal_id, product_id, name, amount, unit, included, position) "
                + "select gen_random_uuid(), id, ?::uuid, 'Oats', 50, 'g', true, 0 from user_meals where user_id = ?", productId, id);
        jdbc.update("insert into shopping_list_recipe_ingredients (id, list_recipe_id, product_id, name, amount, unit, position) "
                + "select gen_random_uuid(), id, ?::uuid, 'Oats', 50, 'g', 0 from shopping_list_recipes where user_id = ?", productId, id);
    }

    private Map<String, List<String>> dataOf(User user) {
        Map<String, List<String>> data = new TreeMap<>();
        jdbc.queryForList(USER_COLUMNS).forEach(column -> {
            String table = (String) column.get("table_name");
            data.put(table, rows(table, column.get("column_name") + " = ?", user));
        });
        data.put("user_profiles", rows("user_profiles", "id = ?", user));
        data.put("app_users", rows("app_users", "id = ?", user));
        data.put("recipe_ingredients", rows("recipe_ingredients", "recipe_id in (select id from recipes where created_by = ?)", user));
        data.put("recipe_images", rows("recipe_images", "recipe_id in (select id from recipes where created_by = ?)", user));
        data.put("user_meal_ingredients", rows("user_meal_ingredients", "meal_id in (select id from user_meals where user_id = ?)", user));
        data.put("shopping_list_recipe_ingredients", rows("shopping_list_recipe_ingredients",
                "list_recipe_id in (select id from shopping_list_recipes where user_id = ?)", user));
        return data;
    }

    private List<String> rows(String table, String condition, User user) {
        return jdbc.queryForList("select t::text from " + table + " t where " + condition + " order by 1", String.class, user.getId());
    }

    private long count(String sql, Object... arguments) {
        return jdbc.queryForObject("select count(*) from " + sql, Long.class, arguments);
    }

    @Test
    void removesEverythingOfTheUserAndNothingOfOthers() throws Exception {
        fillAccount(leaver);
        fillAccount(neighbour);
        Map<String, List<String>> neighbourData = dataOf(neighbour);
        assertThat(dataOf(leaver)).allSatisfy((table, rows) -> assertThat(rows).as(table).isNotEmpty());
        long ingredients = count("recipe_ingredients");
        long images = count("recipe_images");
        long mealIngredients = count("user_meal_ingredients");
        long listIngredients = count("shopping_list_recipe_ingredients");
        Map<String, List<String>> leaverData = dataOf(leaver);

        deleteAccount(leaver).andExpect(status().isNoContent());

        assertThat(dataOf(leaver)).allSatisfy((table, rows) -> assertThat(rows).as(table).isEmpty());
        assertThat(count("recipe_ingredients")).isEqualTo(ingredients - leaverData.get("recipe_ingredients").size());
        assertThat(count("recipe_images")).isEqualTo(images - leaverData.get("recipe_images").size());
        assertThat(count("user_meal_ingredients")).isEqualTo(mealIngredients - leaverData.get("user_meal_ingredients").size());
        assertThat(count("shopping_list_recipe_ingredients"))
                .isEqualTo(listIngredients - leaverData.get("shopping_list_recipe_ingredients").size());
        assertThat(dataOf(neighbour)).isEqualTo(neighbourData);
        verify(clerkUsers).delete(clerkId(leaver));
        verify(storage, timeout(5000)).deleteAll(eq(leaver.getId()), any());
        verify(storage, never()).deleteAll(eq(neighbour.getId()), any());
    }

    @Test
    void keepsPublicRecipesWithoutTheAuthorAndPhotos() throws Exception {
        String productId = createProduct(leaver);
        String recipeId = createRecipe(leaver, productId);
        publish(recipeId);
        String mealId = planRecipe(neighbour, recipeId);
        send("POST", "/api/recipes/" + recipeId + "/saved", null, neighbour).andExpect(status().is2xxSuccessful());
        Map<String, List<String>> neighbourData = dataOf(neighbour);

        deleteAccount(leaver).andExpect(status().isNoContent());

        assertThat(dataOf(neighbour)).isEqualTo(neighbourData);
        send("GET", "/api/recipes/" + recipeId, null, neighbour)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Porridge"))
                .andExpect(jsonPath("$.kcal").value(50.5))
                .andExpect(jsonPath("$.images.length()").value(0))
                .andExpect(jsonPath("$.created_by").isEmpty())
                .andExpect(jsonPath("$.ingredients[0].product.id").value(productId));
        send("GET", "/api/meals/" + mealId, null, neighbour).andExpect(status().isOk());
    }

    @Test
    void removesAPublicRecipeThatTheUserArchivedAndNobodyUses() throws Exception {
        String recipeId = createRecipe(leaver, createProduct(leaver));
        publish(recipeId);
        send("PATCH", "/api/recipes/" + recipeId + "/archive", null, leaver).andExpect(status().isOk());

        deleteAccount(leaver).andExpect(status().isNoContent());

        assertThat(count("recipes where id = ?::uuid", recipeId)).isZero();
    }

    @Test
    void keepsVerifiedProductsWithoutTheAuthor() throws Exception {
        User admin = saveUser(UserRole.ADMIN);
        String productId = createProduct(admin);
        String recipeId = createRecipe(neighbour, productId);

        deleteAccount(admin).andExpect(status().isNoContent());

        assertThat(count("products where id = ?::uuid and created_by is null", productId)).isEqualTo(1);
        send("GET", "/api/recipes/" + recipeId, null, neighbour)
                .andExpect(jsonPath("$.ingredients[0].product.id").value(productId));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "insert into saved_recipes (id, user_id, recipe_id) values (gen_random_uuid(), :other, :recipe)",
            "insert into user_meals (id, user_id, recipe_id, meal_date, meal_type) values (gen_random_uuid(), :other, :recipe, '2026-12-22', 'lunch')",
            "insert into shopping_list (id, user_id, recipe_id, ingredient_name) values (gen_random_uuid(), :other, :recipe, 'Oats')",
            "insert into shopping_list_recipes (id, user_id, recipe_id) values (gen_random_uuid(), :other, :recipe)",
            "insert into saved_products (id, user_id, product_id) values (gen_random_uuid(), :other, :product)",
            "insert into user_meals (id, user_id, product_id, meal_date, meal_type) values (gen_random_uuid(), :other, :product, '2026-12-22', 'lunch')",
            """
            with meal as (insert into user_meals (id, user_id, meal_date, meal_type)
                          values (gen_random_uuid(), :other, '2026-12-22', 'lunch') returning id)
            insert into user_meal_ingredients (id, meal_id, product_id, name, amount, unit, included, position)
            select gen_random_uuid(), id, :product, 'Oats', 50, 'g', true, 0 from meal
            """,
            """
            with sample as (select id from recipes where created_by is null limit 1),
                 listed as (insert into shopping_list_recipes (id, user_id, recipe_id)
                            select gen_random_uuid(), :other, id from sample returning id)
            insert into shopping_list_recipe_ingredients (id, list_recipe_id, product_id, name, amount, unit, position)
            select gen_random_uuid(), id, :product, 'Oats', 50, 'g', 0 from listed
            """
    })
    void stopsWithoutRemovingAnythingWhenSomeoneElseUsesPrivateContent(String reference) throws Exception {
        String productId = createProduct(leaver);
        String recipeId = createRecipe(leaver, productId);
        jdbc.update("insert into recipes (id, name, visibility) values (gen_random_uuid(), 'Sample', 'PUBLIC')");
        jdbc.update(reference.replace(":other", "'" + neighbour.getId() + "'")
                .replace(":recipe", "'" + recipeId + "'").replace(":product", "'" + productId + "'"));
        Map<String, List<String>> leaverData = dataOf(leaver);
        Map<String, List<String>> neighbourData = dataOf(neighbour);

        deleteAccount(leaver)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value(
                        "We could not delete your account automatically. Write to kontakt@mealories.com and we will do it for you."));

        assertThat(dataOf(leaver)).isEqualTo(leaverData);
        assertThat(dataOf(neighbour)).isEqualTo(neighbourData);
        verify(clerkUsers, never()).delete(any());
        verify(storage, never()).deleteAll(any(), any());
    }

    @Test
    void stopsWhenAnotherRecipeUsesAPrivateProduct() throws Exception {
        String productId = createProduct(leaver);
        String recipeId = createRecipe(neighbour, createProduct(neighbour));
        jdbc.update("update recipe_ingredients set product_id = ?::uuid where recipe_id = ?::uuid", productId, recipeId);

        deleteAccount(leaver).andExpect(status().isConflict());

        assertThat(count("recipe_ingredients where product_id = ?::uuid", productId)).isEqualTo(1);
    }

    @Test
    void keepsAllDataWhenClerkFails() throws Exception {
        fillAccount(leaver);
        Map<String, List<String>> data = dataOf(leaver);
        doThrow(new ApiException(HttpStatus.BAD_GATEWAY, "account.deletion-failed")).when(clerkUsers).delete(clerkId(leaver));

        deleteAccount(leaver)
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error").value("Could not delete the account. Your data is still here. Try again in a moment."));

        assertThat(dataOf(leaver)).isEqualTo(data);
        verify(storage, never()).deleteAll(any(), any());
        send("GET", "/api/auth/me", null, leaver).andExpect(status().isOk());
    }

    @Test
    void aTokenIssuedBeforeTheDeletionDoesNotBringTheAccountBack() throws Exception {
        deleteAccount(leaver).andExpect(status().isNoContent());

        send("GET", "/api/auth/me", null, leaver).andExpect(status().isUnauthorized());
        assertThat(count("app_users where email = ?", leaver.getEmail())).isZero();
    }

    @Test
    void theSameEmailCanStartANewAccount() throws Exception {
        deleteAccount(leaver).andExpect(status().isNoContent());

        String token = ClerkTokens.token("user_" + UUID.randomUUID()).email(leaver.getEmail(), true).build();
        mockMvc.perform(request(HttpMethod.GET, "/api/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void triesToRemovePhotosAgainAndKeepsThoseUsedByOthers() throws Exception {
        String recipeId = createRecipe(neighbour, createProduct(neighbour));
        String usedPhoto = jdbc.queryForObject("select url from recipe_images where recipe_id = ?::uuid", String.class, recipeId);
        doThrow(new ResourceAccessException("Timeout")).doNothing().when(storage).deleteAll(eq(leaver.getId()), any());

        deleteAccount(leaver).andExpect(status().isNoContent());

        ArgumentCaptor<Predicate<String>> stillUsed = ArgumentCaptor.captor();
        verify(storage, timeout(5000).times(2)).deleteAll(eq(leaver.getId()), stillUsed.capture());
        assertThat(stillUsed.getValue().test(usedPhoto)).isTrue();
        assertThat(stillUsed.getValue().test("https://cdn.example.com/unused.jpg")).isFalse();
    }

    @Test
    void reportsPhotosThatCannotBeRemovedWithoutFailingTheDeletion() throws Exception {
        doThrow(new ResourceAccessException("Timeout")).when(storage).deleteAll(eq(leaver.getId()), any());

        deleteAccount(leaver).andExpect(status().isNoContent());

        verify(storage, timeout(5000).times(3)).deleteAll(eq(leaver.getId()), any());
    }

    @Test
    void requiresSigningIn() throws Exception {
        mockMvc.perform(request(HttpMethod.DELETE, "/api/account")).andExpect(status().isUnauthorized());
    }
}
