package com.mealories.server.recipeimport;

public enum ImportAttemptStatus {
    PENDING,
    SUCCEEDED,
    FAILED,
    PROVIDER_REJECTED,
    PROVIDER_LIMIT,
    EXTRA_REQUEST,
    EXTRA_RECIPE,
    PHOTO_GROUPING,
    SOURCE_FAILED
}
