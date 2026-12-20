package com.mealories.server.user;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

enum FeatureTip {
    PLAN_COPY_DAY,
    PLAN_DAY_SUMMARY,
    PLAN_MOVE_MEAL,
    RECIPES_SAVE,
    RECIPES_SHARE,
    ADD_FOOD_SCAN,
    ADD_FOOD_SEVERAL,
    SHOPPING_DEPARTMENT,
    SHOPPING_HIDE_SUGGESTION,
    RECIPE_PORTIONS,
    RECIPE_ADJUST,
    RECIPE_ADJUST_AMOUNT,
    PROFILE_DAILY_GOAL,
    PROFILE_WEIGHT,
    IMPORT_SUGGESTION;

    String id() {
        return name().toLowerCase(Locale.ROOT).replace('_', '-');
    }

    static Optional<FeatureTip> withId(String id) {
        return Arrays.stream(values()).filter(tip -> tip.id().equals(id)).findFirst();
    }
}
