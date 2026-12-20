package com.mealories.server.meal;

import com.mealories.server.handler.ApiException;
import com.mealories.server.handler.InputChecks;
import com.mealories.server.product.Product;
import com.mealories.server.product.ProductRepository;
import com.mealories.server.recipe.Recipe;
import com.mealories.server.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
class MealIngredients {

    static final String NAME_MISSING = "recipe.ingredient-name-missing";
    static final String AMOUNT_MISSING = "recipe.ingredient-amount-missing";
    static final String NONE_INCLUDED = "meal.ingredients-none-included";
    static final String RECIPE_REQUIRED = "meal.ingredients-recipe-required";
    static final String PRODUCT_NOT_FOUND = "error.not-found";

    private final ProductRepository productRepository;
    private final MealIngredientRepository mealIngredientRepository;

    void replace(UserMeal meal, List<MealIngredient> requested) {
        List<MealIngredient> ingredients = requested == null ? List.of() : requested;
        ingredients.forEach(MealIngredients::validate);
        if (!ingredients.isEmpty()) {
            InputChecks.require(meal.getRecipe() != null, RECIPE_REQUIRED);
            InputChecks.require(ingredients.stream().anyMatch(MealIngredient::isIncluded), NONE_INCLUDED);
        }
        Map<UUID, Product> products = findProducts(ingredients);
        for (int position = 0; position < ingredients.size(); position++) {
            MealIngredient ingredient = ingredients.get(position);
            ingredient.setId(null);
            ingredient.setMeal(meal);
            ingredient.setPosition(position);
            ingredient.setProduct(availableProduct(ingredient, products, meal));
        }
        meal.getIngredients().clear();
        meal.getIngredients().addAll(ingredients);
    }

    private static void validate(MealIngredient ingredient) {
        InputChecks.require(ingredient != null, NAME_MISSING);
        InputChecks.requireName(ingredient.getName(), NAME_MISSING);
        InputChecks.require(ingredient.getAmount() != null && InputChecks.isNotNegative(ingredient.getAmount()), AMOUNT_MISSING);
        InputChecks.requireName(ingredient.getUnit(), AMOUNT_MISSING);
        InputChecks.requireNameLength(ingredient.getSection());
    }

    private Map<UUID, Product> findProducts(List<MealIngredient> ingredients) {
        List<UUID> ids = ingredients.stream().map(MealIngredients::productId).filter(Objects::nonNull).distinct().toList();
        return productRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Product::getId, Function.identity()));
    }

    private Product availableProduct(MealIngredient ingredient, Map<UUID, Product> products, UserMeal meal) {
        UUID id = productId(ingredient);
        if (id == null) {
            return null;
        }
        Product product = products.get(id);
        if (product == null || !isAvailable(product, meal)) {
            throw new ApiException(HttpStatus.NOT_FOUND, PRODUCT_NOT_FOUND);
        }
        return product;
    }

    private boolean isAvailable(Product product, UserMeal meal) {
        User user = meal.getUser();
        return product.isVisibleTo(user) || isUsedIn(meal.getRecipe(), product)
                || mealIngredientRepository.existsByProductAndMealUser(product, user);
    }

    private static boolean isUsedIn(Recipe recipe, Product product) {
        return recipe.getIngredients().stream()
                .anyMatch(used -> used.getProduct() != null && product.getId().equals(used.getProduct().getId()));
    }

    private static UUID productId(MealIngredient ingredient) {
        return ingredient.getProduct() == null ? null : ingredient.getProduct().getId();
    }
}
