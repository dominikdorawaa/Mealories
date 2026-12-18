package com.mealories.server.shoppinglist;

import com.mealories.server.database.Collations;
import com.mealories.server.user.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ShoppingListRepository extends JpaRepository<ShoppingListItem, UUID> {
    @Query("select s from ShoppingListItem s where s.user = :user order by s.isChecked, collate(s.ingredientName as "
            + Collations.POLISH_NAMES + "), s.id")
    List<ShoppingListItem> findByUserOrderByIsCheckedAscIngredientNameAsc(User user);
    Optional<ShoppingListItem> findByIdAndUser(UUID id, User user);

    void deleteByUser(User user);

    void deleteByUserAndIdIn(User user, List<UUID> ids);

    @Modifying(flushAutomatically = true)
    @Query(value = "insert into shopping_list (id, user_id, ingredient_name, is_checked, created_at) "
            + "values (:id, :userId, :name, false, now()) on conflict (id) do nothing", nativeQuery = true)
    void insertNew(UUID id, UUID userId, String name);
}
