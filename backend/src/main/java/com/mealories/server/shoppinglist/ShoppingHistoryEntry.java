package com.mealories.server.shoppinglist;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "shopping_history")
@Data
@NoArgsConstructor
public class ShoppingHistoryEntry {

    @Id
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private String name;

    @Column(name = "name_key", nullable = false, columnDefinition = "text")
    private String nameKey;

    @Column(name = "times_added", nullable = false)
    private int timesAdded;

    @Column(name = "last_add_id")
    private UUID lastAddId;

    @Column(name = "last_added_at", nullable = false)
    private OffsetDateTime lastAddedAt;
}
