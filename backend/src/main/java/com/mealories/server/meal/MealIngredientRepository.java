package com.mealories.server.meal;

import com.mealories.server.product.Product;
import com.mealories.server.user.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface MealIngredientRepository extends JpaRepository<MealIngredient, UUID> {
    boolean existsByProduct(Product product);

    boolean existsByProductAndMealUser(Product product, User user);
}
