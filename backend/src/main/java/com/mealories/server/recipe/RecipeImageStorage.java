package com.mealories.server.recipe;

import java.util.UUID;
import java.util.function.Predicate;

public interface RecipeImageStorage {

    String store(String path, byte[] content, String contentType);

    void delete(String url, UUID ownerId);

    void deleteAll(UUID ownerId, Predicate<String> stillUsed);
}
