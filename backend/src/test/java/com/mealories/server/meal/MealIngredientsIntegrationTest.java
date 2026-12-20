package com.mealories.server.meal;

import com.mealories.server.TestcontainersConfiguration;
import com.mealories.server.auth.ClerkTokens;
import com.mealories.server.product.Product;
import com.mealories.server.product.ProductRepository;
import com.mealories.server.product.ProductStatus;
import com.mealories.server.recipe.Recipe;
import com.mealories.server.recipe.RecipeIngredient;
import com.mealories.server.recipe.RecipeRepository;
import com.mealories.server.recipe.RecipeVisibility;
import com.mealories.server.user.User;
import com.mealories.server.user.UserRepository;
import com.mealories.server.user.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class MealIngredientsIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private RecipeRepository recipeRepository;

    @Autowired
    private ObjectMapper objectMapper;

    private User cook;
    private Product eggs;
    private Product bacon;
    private Recipe recipe;

    @BeforeEach
    void createRecipe() {
        cook = saveUser();
        eggs = saveProduct("Eggs", ProductStatus.VERIFIED, null);
        bacon = saveProduct("Bacon", ProductStatus.VERIFIED, null);
        recipe = saveRecipe(cook, RecipeVisibility.PRIVATE, eggs, bacon);
    }

    private User saveUser() {
        User user = new User();
        user.setEmail("meal-ingredients-" + UUID.randomUUID() + "@example.com");
        user.setRole(UserRole.USER);
        return userRepository.save(user);
    }

    private Product saveProduct(String name, ProductStatus status, User author) {
        Product product = new Product();
        product.setName(name + " " + UUID.randomUUID());
        product.setKcal(100.0);
        product.setUnit("100g");
        product.setStatus(status);
        product.setCreatedBy(author == null ? null : author.getId());
        return productRepository.save(product);
    }

    private Recipe saveRecipe(User author, RecipeVisibility visibility, Product... products) {
        Recipe saved = new Recipe();
        saved.setName("Scrambled eggs");
        saved.setCreatedBy(author.getId());
        saved.setVisibility(visibility);
        List<RecipeIngredient> ingredients = new ArrayList<>();
        for (Product product : products) {
            RecipeIngredient ingredient = new RecipeIngredient();
            ingredient.setRecipe(saved);
            ingredient.setName(product.getName());
            ingredient.setAmount(100.0);
            ingredient.setUnit("g");
            ingredient.setProduct(product);
            ingredients.add(ingredient);
        }
        saved.setIngredients(ingredients);
        return recipeRepository.save(saved);
    }

    private static String ingredient(String name, double amount, boolean included, Product product) {
        return "{\"name\":\"%s\",\"amount\":%s,\"unit\":\"g\",\"included\":%s,\"product\":%s}".formatted(name, amount,
                included, product == null ? "null" : "{\"id\":\"" + product.getId() + "\"}");
    }

    private static String mealOf(Recipe recipe, String ingredients) {
        return "{\"meal_date\":\"2026-12-19\",\"meal_type\":\"breakfast\",\"portions_consumed\":1,\"recipe\":{\"id\":\""
                + recipe.getId() + "\"},\"ingredients\":" + ingredients + "}";
    }

    private ResultActions send(HttpMethod method, String path, String body) throws Exception {
        var request = request(method, path)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + ClerkTokens.forUser(cook))
                .header(HttpHeaders.ACCEPT_LANGUAGE, "en");
        return mockMvc.perform(body == null ? request : request.contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String addMeal(String ingredients) throws Exception {
        String response = send(HttpMethod.POST, "/api/meals", mealOf(recipe, ingredients))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asString();
    }

    @Test
    void remembersIngredientsChangedForOneMealAndKeepsTheRecipe() throws Exception {
        String id = addMeal("[" + ingredient("Eggs", 80, true, eggs) + "," + ingredient("Bacon", 100, false, bacon) + "]");

        send(HttpMethod.GET, "/api/meals/" + id, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ingredients.length()").value(2))
                .andExpect(jsonPath("$.ingredients[0].name").value("Eggs"))
                .andExpect(jsonPath("$.ingredients[0].amount").value(80.0))
                .andExpect(jsonPath("$.ingredients[0].included").value(true))
                .andExpect(jsonPath("$.ingredients[0].product.kcal").value(100.0))
                .andExpect(jsonPath("$.ingredients[1].name").value("Bacon"))
                .andExpect(jsonPath("$.ingredients[1].included").value(false));
        send(HttpMethod.GET, "/api/recipes/" + recipe.getId(), null)
                .andExpect(jsonPath("$.ingredients.length()").value(2))
                .andExpect(jsonPath("$.ingredients[0].amount").value(100.0));
    }

    @Test
    void mealWithoutChangesHasNoOwnIngredients() throws Exception {
        String id = addMeal("null");

        send(HttpMethod.GET, "/api/meals/" + id, null).andExpect(jsonPath("$.ingredients.length()").value(0));
    }

    @Test
    void updateReplacesKeepsOrClearsTheChanges() throws Exception {
        String id = addMeal("[" + ingredient("Eggs", 80, true, eggs) + "]");

        send(HttpMethod.PUT, "/api/meals/" + id, "{\"portions_consumed\":2}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ingredients[0].amount").value(80.0));
        send(HttpMethod.PUT, "/api/meals/" + id, "{\"portions_consumed\":2,\"ingredients\":["
                + ingredient("Bacon", 30, true, bacon) + "]}")
                .andExpect(status().isOk());
        send(HttpMethod.GET, "/api/meals/" + id, null)
                .andExpect(jsonPath("$.ingredients.length()").value(1))
                .andExpect(jsonPath("$.ingredients[0].name").value("Bacon"));
        send(HttpMethod.PUT, "/api/meals/" + id, "{\"portions_consumed\":2,\"ingredients\":[]}")
                .andExpect(status().isOk());
        send(HttpMethod.GET, "/api/meals/" + id, null).andExpect(jsonPath("$.ingredients.length()").value(0));
    }

    @Test
    void deletesAMealWithChangedIngredients() throws Exception {
        String id = addMeal("[" + ingredient("Eggs", 80, true, eggs) + "]");

        send(HttpMethod.DELETE, "/api/meals/" + id, null).andExpect(status().isOk());
        send(HttpMethod.GET, "/api/meals/" + id, null).andExpect(status().isNotFound());
    }

    @Test
    void acceptsIngredientsThatHaveNoProductInTheRecipe() throws Exception {
        addMeal("[" + ingredient("Eggs", 80, true, eggs) + "," + ingredient("Pinch of love", 1, true, null) + "]");
    }

    @Test
    void acceptsAnotherAuthorsPendingProductOnlyWhenItComesFromTheRecipe() throws Exception {
        User author = saveUser();
        Product pending = saveProduct("Homemade sauce", ProductStatus.PENDING, author);
        String ingredients = "[" + ingredient("Sauce", 20, true, pending) + "]";

        send(HttpMethod.POST, "/api/meals", mealOf(recipe, ingredients)).andExpect(status().isNotFound());

        recipe = saveRecipe(author, RecipeVisibility.PUBLIC, pending);
        String id = addMeal(ingredients);
        recipe = saveRecipe(cook, RecipeVisibility.PRIVATE, eggs);
        addMeal(ingredients);
        send(HttpMethod.PUT, "/api/meals/" + id, "{\"portions_consumed\":1,\"ingredients\":" + ingredients + "}")
                .andExpect(status().isOk());
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "{\"name\":\" \",\"amount\":1,\"unit\":\"g\",\"included\":true} | Enter the name of every ingredient.",
            "{\"name\":\"Eggs\",\"amount\":-1,\"unit\":\"g\",\"included\":true} | Enter the amount of every ingredient.",
            "{\"name\":\"Eggs\",\"unit\":\"g\",\"included\":true} | Enter the amount of every ingredient.",
            "{\"name\":\"Eggs\",\"amount\":1,\"unit\":\" \",\"included\":true} | Enter the amount of every ingredient.",
            "{\"name\":\"Eggs\",\"amount\":1,\"unit\":\"g\",\"included\":false} | Keep at least one ingredient in the meal.",
            "null | Enter the name of every ingredient."
    })
    void rejectsInvalidIngredients(String ingredient, String message) throws Exception {
        send(HttpMethod.POST, "/api/meals", mealOf(recipe, "[" + ingredient + "]"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(message));
    }

    @Test
    void rejectsIngredientsForAMealWithoutARecipe() throws Exception {
        send(HttpMethod.POST, "/api/meals", "{\"meal_date\":\"2026-12-19\",\"meal_type\":\"breakfast\","
                + "\"manual_name\":\"Snack\",\"ingredients\":[" + ingredient("Eggs", 80, true, eggs) + "]}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Only a recipe in the plan can have its own ingredients."));
    }

    private ResultActions addToShoppingList(String mealId) throws Exception {
        return send(HttpMethod.POST, "/api/shopping-list/recipes",
                "{\"recipe\":{\"id\":\"" + recipe.getId() + "\"},\"portions\":2,\"meal_id\":" + mealId + "}");
    }

    @Test
    void shoppingListKeepsTheIngredientsUsedInTheMealWhenItWasAdded() throws Exception {
        String id = addMeal("[" + ingredient("Eggs", 80, true, eggs) + "," + ingredient("Bacon", 100, false, bacon) + "]");

        addToShoppingList("\"" + id + "\"").andExpect(status().isOk());
        send(HttpMethod.DELETE, "/api/meals/" + id, null).andExpect(status().isOk());

        send(HttpMethod.GET, "/api/shopping-list/recipes", null)
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].portions").value(2.0))
                .andExpect(jsonPath("$[0].ingredients.length()").value(1))
                .andExpect(jsonPath("$[0].ingredients[0].name").value("Eggs"))
                .andExpect(jsonPath("$[0].ingredients[0].amount").value(80.0))
                .andExpect(jsonPath("$[0].ingredients[0].product.kcal").value(100.0));
        send(HttpMethod.DELETE, "/api/shopping-list/clear", null).andExpect(status().isOk());
        send(HttpMethod.GET, "/api/shopping-list/recipes", null).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void shoppingListUsesTheRecipeWhenNoMealIsGivenAndRejectsMealsOfOthers() throws Exception {
        String id = addMeal("[" + ingredient("Eggs", 80, true, eggs) + "]");
        addToShoppingList("null").andExpect(status().isOk()).andExpect(jsonPath("$.ingredients.length()").value(0));

        cook = saveUser();
        recipe = saveRecipe(cook, RecipeVisibility.PRIVATE, eggs);
        addToShoppingList("\"" + id + "\"").andExpect(status().isNotFound());
    }

    @Test
    void deletingAProductUsedOnlyInAChangedMealKeepsTheMeal() throws Exception {
        Product own = saveProduct("Own cheese", ProductStatus.PENDING, cook);
        String id = addMeal("[" + ingredient("Cheese", 20, true, own) + "]");

        send(HttpMethod.DELETE, "/api/products/" + own.getId(), null).andExpect(status().isOk());

        send(HttpMethod.GET, "/api/meals/" + id, null)
                .andExpect(jsonPath("$.ingredients[0].product.deleted").value(true));
    }
}
