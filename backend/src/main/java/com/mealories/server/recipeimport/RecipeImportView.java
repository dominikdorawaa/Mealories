package com.mealories.server.recipeimport;

import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record RecipeImportView(UUID id, RecipeImportStatus status, List<Item> recipes, String error, Instant createdAt,
                                String sourceLabel) {

    public record Item(int index, JsonNode recipe) {
    }
}
