package com.mealories.server.shoppinglist;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ShoppingHistoryRepository extends JpaRepository<ShoppingHistoryEntry, UUID> {
    List<ShoppingHistoryEntry> findTop200ByUserIdOrderByTimesAddedDescLastAddedAtDescNameAsc(UUID userId);

    void deleteByUserIdAndNameKey(UUID userId, String nameKey);

    @Modifying(flushAutomatically = true)
    @Query(value = "insert into shopping_history (id, user_id, name, name_key, times_added) "
            + "values (gen_random_uuid(), :userId, :name, :nameKey, 1) "
            + "on conflict (user_id, name_key) do update set name = excluded.name, "
            + "times_added = shopping_history.times_added + 1, last_added_at = now()", nativeQuery = true)
    void remember(UUID userId, String name, String nameKey);
}
