package com.mealories.server.shoppinglist;

import com.mealories.server.recipe.Recipe;
import com.mealories.server.user.User;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.DynamicUpdate;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "shopping_list")
@DynamicUpdate
@Data
@NoArgsConstructor
public class ShoppingListItem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "ingredient_name", nullable = false)
    private String ingredientName;

    @Column(name = "original_name")
    private String originalName;

    private Double quantity;

    private String unit;

    @Column(name = "is_checked")
    private Boolean isChecked = false;

    private String category;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "recipe_id")
    private Recipe recipe;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;

    public void rename(String newName) {
        if (originalName == null) {
            originalName = ingredientName;
        }
        ingredientName = newName;
    }
}
