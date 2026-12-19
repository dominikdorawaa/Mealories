package com.mealories.server.recipeimport;

import java.util.List;

public record RecipePhotoGroups(List<Group> groups) {

    public record Group(String name, List<Integer> photos) {
    }
}
