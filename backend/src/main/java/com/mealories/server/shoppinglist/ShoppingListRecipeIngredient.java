package com.mealories.server.shoppinglist;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.mealories.server.meal.MealIngredient;
import com.mealories.server.product.Product;
import jakarta.persistence.*;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

import java.util.UUID;

@Entity
@Table(name = "shopping_list_recipe_ingredients")
@Data
@NoArgsConstructor
public class ShoppingListRecipeIngredient {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "list_recipe_id", nullable = false)
    @JsonIgnore
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private ShoppingListRecipe listRecipe;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private Double amount;

    @Column(nullable = false)
    private String unit;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "product_id")
    private Product product;

    @Column(nullable = false)
    @JsonIgnore
    private int position;

    static ShoppingListRecipeIngredient copyOf(MealIngredient source, ShoppingListRecipe listRecipe) {
        ShoppingListRecipeIngredient copy = new ShoppingListRecipeIngredient();
        copy.setListRecipe(listRecipe);
        copy.setName(source.getName());
        copy.setAmount(source.getAmount());
        copy.setUnit(source.getUnit());
        copy.setProduct(source.getProduct());
        copy.setPosition(source.getPosition());
        return copy;
    }
}
