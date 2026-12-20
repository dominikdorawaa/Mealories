package com.mealories.server.meal;

import com.mealories.server.handler.ApiException;
import com.mealories.server.product.Product;
import com.mealories.server.product.ProductService;
import com.mealories.server.recipe.Recipe;
import com.mealories.server.recipe.RecipeService;
import com.mealories.server.user.User;
import com.mealories.server.user.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class MealServiceTest {

    private static final String EMAIL = "cook@example.com";
    private static final LocalDate DATE = LocalDate.of(2026, 3, 14);

    private final UserMealRepository userMealRepository = mock(UserMealRepository.class);
    private final UserService userService = mock(UserService.class);
    private final ProductService productService = mock(ProductService.class);
    private final RecipeService recipeService = mock(RecipeService.class);
    private final RecentMeals recentMeals = mock(RecentMeals.class);
    private final MealIngredients mealIngredients = mock(MealIngredients.class);
    private final MealService mealService = new MealService(userMealRepository, userService, productService,
            recipeService, recentMeals, mealIngredients);

    private final User user = new User();

    @BeforeEach
    void signIn() {
        user.setId(UUID.randomUUID());
        user.setEmail(EMAIL);
        when(userService.requireUser(EMAIL)).thenReturn(user);
        when(userMealRepository.save(any(UserMeal.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    private static UserMeal meal() {
        UserMeal meal = new UserMeal();
        meal.setMealDate(DATE);
        meal.setMealType("breakfast");
        return meal;
    }

    @Test
    void findsMealsInGivenRange() {
        List<UserMeal> meals = List.of(meal());
        LocalDate to = DATE.plusDays(6);
        when(userMealRepository.findInRange(user, DATE, to)).thenReturn(meals);

        assertThat(mealService.findInRange(EMAIL, DATE, to)).isSameAs(meals);
    }

    @Test
    void findsAllMealsWhenRangeIsOpen() {
        List<UserMeal> meals = List.of(meal());
        when(userMealRepository.findInRange(user, MealService.FIRST_DATE, MealService.LAST_DATE)).thenReturn(meals);

        assertThat(mealService.findInRange(EMAIL, null, null)).isSameAs(meals);
    }

    @Test
    void findsMealsForDay() {
        List<UserMeal> meals = List.of(meal());
        when(userMealRepository.findByUserAndMealDate(user, DATE)).thenReturn(meals);

        assertThat(mealService.findForDay(EMAIL, DATE)).isSameAs(meals);
    }

    @Test
    void findsRecentMeals() {
        List<RecentMeals.RecentMeal> recent = List.of(new RecentMeals.RecentMeal(null, null, null));
        when(recentMeals.find(user)).thenReturn(recent);

        assertThat(mealService.findRecent(EMAIL)).isSameAs(recent);
    }

    @Test
    void findsOnlyOwnMeal() {
        UUID id = UUID.randomUUID();
        UserMeal meal = meal();
        when(userMealRepository.findByIdAndUser(id, user)).thenReturn(Optional.of(meal));

        assertThat(mealService.findOwn(id, EMAIL)).containsSame(meal);
        assertThat(mealService.findOwn(UUID.randomUUID(), EMAIL)).isEmpty();
    }

    @Test
    void addsMealForSignedInUserWithReferencedFoods() {
        Product product = new Product();
        product.setId(UUID.randomUUID());
        Recipe recipe = new Recipe();
        recipe.setId(UUID.randomUUID());
        Product foundProduct = new Product();
        Recipe foundRecipe = new Recipe();
        when(productService.findReferenced(product, EMAIL)).thenReturn(foundProduct);
        when(recipeService.findReferenced(recipe, EMAIL)).thenReturn(foundRecipe);
        UserMeal meal = meal();
        meal.setId(UUID.randomUUID());
        meal.setProduct(product);
        meal.setRecipe(recipe);

        UserMeal saved = mealService.add(meal, EMAIL);

        assertThat(saved.getId()).isNull();
        assertThat(saved.getUser()).isSameAs(user);
        assertThat(saved.getProduct()).isSameAs(foundProduct);
        assertThat(saved.getRecipe()).isSameAs(foundRecipe);
        verify(userMealRepository).save(meal);
    }

    @Test
    void rejectsMealWithoutDate() {
        UserMeal meal = meal();
        meal.setMealDate(null);

        assertRejected(meal, "meal.date-missing");
    }

    @Test
    void rejectsMealWithoutType() {
        UserMeal meal = meal();
        meal.setMealType(" ");

        assertRejected(meal, "meal.type-missing");
    }

    @Test
    void rejectsMealWithNegativeNutrition() {
        UserMeal meal = meal();
        meal.setManualKcal(-1.0);

        assertRejected(meal, "validation.nutrition.negative");
    }

    @Test
    void rejectsMealWithoutPositivePortions() {
        UserMeal meal = meal();
        meal.setPortionsConsumed(0.0);

        assertRejected(meal, "validation.portions.not-positive");
    }

    private void assertRejected(UserMeal meal, String messageKey) {
        assertThatThrownBy(() -> mealService.add(meal, EMAIL))
                .isInstanceOf(ApiException.class)
                .hasMessage(messageKey);
        verify(userMealRepository, never()).save(any());
    }

    @Test
    void updatesOnlyEditableFieldsOfOwnMeal() {
        UUID id = UUID.randomUUID();
        UserMeal meal = meal();
        when(userMealRepository.findByIdAndUser(id, user)).thenReturn(Optional.of(meal));
        UserMeal details = new UserMeal();
        details.setMealType("dinner");
        details.setManualName("Owsianka");
        details.setManualKcal(350.0);
        details.setManualProtein(12.0);
        details.setManualFat(8.0);
        details.setManualCarbs(55.0);
        details.setPortionsConsumed(1.5);
        details.setMeasureCode("g");
        details.setMeasureAmount(250.0);

        UserMeal updated = mealService.update(id, details, EMAIL).orElseThrow();

        assertThat(updated).isSameAs(meal);
        assertThat(updated.getMealType()).isEqualTo("breakfast");
        assertThat(updated.getManualName()).isEqualTo("Owsianka");
        assertThat(updated.getManualKcal()).isEqualTo(350.0);
        assertThat(updated.getManualProtein()).isEqualTo(12.0);
        assertThat(updated.getManualFat()).isEqualTo(8.0);
        assertThat(updated.getManualCarbs()).isEqualTo(55.0);
        assertThat(updated.getPortionsConsumed()).isEqualTo(1.5);
        assertThat(updated.getMeasureCode()).isEqualTo("g");
        assertThat(updated.getMeasureAmount()).isEqualTo(250.0);
    }

    @Test
    void rejectsInvalidUpdate() {
        UUID id = UUID.randomUUID();
        when(userMealRepository.findByIdAndUser(id, user)).thenReturn(Optional.of(meal()));
        UserMeal details = new UserMeal();
        details.setManualName("x".repeat(256));

        assertThatThrownBy(() -> mealService.update(id, details, EMAIL))
                .isInstanceOf(ApiException.class)
                .hasMessage("validation.name.too-long");
        verify(userMealRepository, never()).save(any());
    }

    @Test
    void doesNotUpdateMissingMeal() {
        assertThat(mealService.update(UUID.randomUUID(), meal(), EMAIL)).isEmpty();
        verify(userMealRepository, never()).save(any());
    }

    @Test
    void deletesOwnMeal() {
        UUID id = UUID.randomUUID();
        UserMeal meal = meal();
        when(userMealRepository.findByIdAndUser(id, user)).thenReturn(Optional.of(meal));

        assertThat(mealService.delete(id, EMAIL)).isTrue();
        verify(userMealRepository).delete(meal);
    }

    @Test
    void doesNotDeleteMissingMeal() {
        assertThat(mealService.delete(UUID.randomUUID(), EMAIL)).isFalse();
        verify(userMealRepository, never()).delete(any());
    }
}
