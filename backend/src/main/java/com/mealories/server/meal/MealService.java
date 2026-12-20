package com.mealories.server.meal;

import com.mealories.server.handler.InputChecks;
import com.mealories.server.product.ProductService;
import com.mealories.server.recipe.RecipeService;
import com.mealories.server.user.User;
import com.mealories.server.user.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class MealService {

    static final LocalDate FIRST_DATE = LocalDate.of(1, 1, 1);
    static final LocalDate LAST_DATE = LocalDate.of(9999, 12, 31);

    private final UserMealRepository userMealRepository;
    private final UserService userService;
    private final ProductService productService;
    private final RecipeService recipeService;
    private final RecentMeals recentMeals;
    private final MealIngredients mealIngredients;

    public List<UserMeal> findInRange(String email, LocalDate from, LocalDate to) {
        return userMealRepository.findInRange(userService.requireUser(email), from == null ? FIRST_DATE : from,
                to == null ? LAST_DATE : to);
    }

    public List<UserMeal> findForDay(String email, LocalDate date) {
        return userMealRepository.findByUserAndMealDate(userService.requireUser(email), date);
    }

    public List<RecentMeals.RecentMeal> findRecent(String email) {
        return recentMeals.find(userService.requireUser(email));
    }

    public Optional<UserMeal> findOwn(UUID id, String email) {
        return userMealRepository.findByIdAndUser(id, userService.requireUser(email));
    }

    @Transactional
    public UserMeal add(UserMeal meal, String email) {
        User user = userService.requireUser(email);
        InputChecks.require(meal.getMealDate() != null, "meal.date-missing");
        InputChecks.requireName(meal.getMealType(), "meal.type-missing");
        validateAmounts(meal);
        meal.setId(null);
        meal.setUser(user);
        meal.setProduct(productService.findReferenced(meal.getProduct(), email));
        meal.setRecipe(recipeService.findReferenced(meal.getRecipe(), email));
        List<MealIngredient> requested = meal.getIngredients();
        meal.setIngredients(new ArrayList<>());
        mealIngredients.replace(meal, requested);
        return userMealRepository.save(meal);
    }

    @Transactional
    public Optional<UserMeal> update(UUID id, UserMeal details, String email) {
        return findOwn(id, email).map(meal -> {
            validateAmounts(details);
            meal.setManualName(details.getManualName());
            meal.setManualKcal(details.getManualKcal());
            meal.setManualProtein(details.getManualProtein());
            meal.setManualFat(details.getManualFat());
            meal.setManualCarbs(details.getManualCarbs());
            meal.setPortionsConsumed(details.getPortionsConsumed());
            meal.setMeasureCode(details.getMeasureCode());
            meal.setMeasureAmount(details.getMeasureAmount());
            if (details.getIngredients() != null) {
                mealIngredients.replace(meal, details.getIngredients());
            }
            return userMealRepository.save(meal);
        });
    }

    public boolean delete(UUID id, String email) {
        Optional<UserMeal> meal = findOwn(id, email);
        meal.ifPresent(userMealRepository::delete);
        return meal.isPresent();
    }

    private static void validateAmounts(UserMeal meal) {
        InputChecks.requireNameLength(meal.getManualName());
        InputChecks.requireNutrition(meal.getManualKcal(), meal.getManualProtein(), meal.getManualFat(),
                meal.getManualCarbs());
        InputChecks.requirePortions(meal.getPortionsConsumed());
    }
}
