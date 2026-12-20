package com.mealories.server.shoppinglist;

import com.mealories.server.meal.MealIngredient;
import com.mealories.server.meal.UserMeal;
import com.mealories.server.recipe.Recipe;
import com.mealories.server.user.User;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.BatchSize;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.Fetch;
import org.hibernate.annotations.FetchMode;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "shopping_list_recipes")
@Data
@NoArgsConstructor
public class ShoppingListRecipe {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "recipe_id", nullable = false)
    private Recipe recipe;

    private Double portions;

    @OneToMany(mappedBy = "listRecipe", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @Fetch(FetchMode.SELECT)
    @BatchSize(size = 100)
    @OrderBy("position")
    private List<ShoppingListRecipeIngredient> ingredients = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;

    void copyIngredients(UserMeal meal) {
        meal.getIngredients().stream()
                .filter(MealIngredient::isIncluded)
                .map(ingredient -> ShoppingListRecipeIngredient.copyOf(ingredient, this))
                .forEach(ingredients::add);
    }
}
