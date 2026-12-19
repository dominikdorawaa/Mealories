package com.mealories.server.recipeimport;

import tools.jackson.databind.JsonNode;

public record ImportItem(JsonNode recipe, ImportItemState state) {

    ImportItem withState(ImportItemState changed) {
        return new ImportItem(recipe, changed);
    }
}
