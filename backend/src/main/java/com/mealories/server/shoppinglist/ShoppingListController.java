package com.mealories.server.shoppinglist;

import com.mealories.server.handler.ApiException;
import com.mealories.server.handler.InputChecks;
import com.mealories.server.recipe.RecipeService;
import com.mealories.server.user.User;
import com.mealories.server.user.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/shopping-list")
public class ShoppingListController {

    public record ItemUpdate(String ingredientName, Boolean keepDepartment, Boolean isChecked) {
    }

    @Autowired
    private ShoppingListRepository shoppingListRepository;

    @Autowired
    private ShoppingListRecipeRepository shoppingListRecipeRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RecipeService recipeService;

    @Autowired
    private ShoppingDepartmentService departmentService;

    private ResponseEntity<?> unauthorized() {
        throw new AuthenticationCredentialsNotFoundException("Authentication required");
    }

    private User getUser(Authentication authentication) {
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }

    @GetMapping
    public ResponseEntity<?> getMyShoppingList(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated())
            return unauthorized();
        User user = getUser(authentication);
        return ResponseEntity.ok(shoppingListRepository.findByUserOrderByIsCheckedAscIngredientNameAsc(user));
    }

    @GetMapping("/recipes")
    public ResponseEntity<?> getMyShoppingListRecipes(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated())
            return unauthorized();
        User user = getUser(authentication);
        return ResponseEntity.ok(shoppingListRecipeRepository.findByUser(user));
    }

    @PostMapping
    public ResponseEntity<?> addTask(@RequestBody ShoppingListItem item, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated())
            return unauthorized();
        User user = getUser(authentication);
        InputChecks.requireName(item.getIngredientName(), "shopping.item-name-missing");
        InputChecks.requireNameLength(item.getOriginalName());
        item.setId(null);
        item.setUser(user);
        item.setRecipe(recipeService.findReferenced(item.getRecipe(), user.getEmail()));
        return ResponseEntity.ok(shoppingListRepository.save(item));
    }

    @PostMapping("/recipes")
    public ResponseEntity<?> addRecipeToList(@RequestBody ShoppingListRecipe recipe, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated())
            return unauthorized();
        User user = getUser(authentication);
        InputChecks.requirePortions(recipe.getPortions());
        recipe.setId(null);
        recipe.setUser(user);
        recipe.setRecipe(recipeService.findReferenced(recipe.getRecipe(), user.getEmail()));
        if (recipe.getRecipe() == null)
            throw new ApiException(HttpStatus.BAD_REQUEST, "error.validation-failed");
        return ResponseEntity.ok(shoppingListRecipeRepository.save(recipe));
    }

    @Transactional
    @PatchMapping("/{id}")
    public ResponseEntity<?> updateItem(@PathVariable UUID id,
            @RequestBody ItemUpdate update, Authentication authentication) {
        User user = getUser(authentication);
        String newName = update.ingredientName();
        return shoppingListRepository.findByIdAndUser(id, user).map(item -> {
            if (newName != null) {
                InputChecks.requireName(newName, "shopping.item-name-missing");
                if (Boolean.TRUE.equals(update.keepDepartment())) {
                    departmentService.copyDepartmentToNewName(user.getId(), item.getIngredientName(), newName);
                }
                item.rename(newName);
            }
            if (update.isChecked() != null) {
                item.setIsChecked(update.isChecked());
            }
            return ResponseEntity.ok(shoppingListRepository.save(item));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteItem(@PathVariable UUID id, Authentication authentication) {
        return shoppingListRepository.findByIdAndUser(id, getUser(authentication)).map(item -> {
            shoppingListRepository.delete(item);
            return ResponseEntity.ok().<Void>build();
        }).orElse(ResponseEntity.notFound().build());
    }

    @Transactional
    @DeleteMapping("/clear")
    public ResponseEntity<?> clearAll(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated())
            return unauthorized();
        User user = getUser(authentication);
        shoppingListRepository.deleteByUser(user);
        shoppingListRecipeRepository.deleteByUser(user);
        return ResponseEntity.ok().build();
    }
}
