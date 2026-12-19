package com.mealories.server.recipeimport;

import com.mealories.server.recipe.UploadMemory;
import com.mealories.server.user.UserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.JsonNode;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.stream.IntStream;

@Slf4j
@Service
@RequiredArgsConstructor
public class RecipePhotoGrouper {

    static final int MAX_PHOTOS = 10;
    static final int MAX_NAME_LENGTH = 100;
    static final String TOO_MANY_PHOTOS = "recipe-import.too-many-images-to-group";
    static final Duration TIME_LIMIT = Duration.ofSeconds(15);
    static final String PROMPT = """
            You sort photos of cooking recipes. Decide which images show the same recipe. Do not read the recipes.
            Answer with one JSON object and nothing else, in this shape:
            {"recipes": [{"name": "", "images": [1]}]}
            Rules:
            - Images are numbered from 1 in the order they are sent. Use every image exactly once.
            - Put images together only when they show parts of one recipe, for example its next page, the rest of
              a scrolled screen or a photo of the finished dish. Such images are usually next to each other.
            - Images with different recipes are separate entries, even when they come from one book or website.
            - An image that shows several recipes is one entry.
            - "name" is the recipe title, written in %s, or "" when you cannot tell it.
            """;

    private final UserService userService;
    private final RecipeImportQuota quota;
    private final UploadMemory uploadMemory;
    private final OpenRouterChat chat;

    public RecipePhotoGroups group(List<MultipartFile> files, String email, Locale language) {
        UUID userId = userService.requireUser(email).getId();
        RecipeImportService.checkPhotos(files, MAX_PHOTOS, TOO_MANY_PHOTOS);
        quota.check(userId);
        try (UploadMemory.Reservation ignored = uploadMemory.reserve(files)) {
            ImportSource source = RecipeImportService.source(files, null);
            int count = source.images().size();
            if (count == 1 || !quota.usePhotoGrouping(userId)) {
                return separate(count);
            }
            return ask(source, userId, language);
        }
    }

    private RecipePhotoGroups ask(ImportSource source, UUID userId, Locale language) {
        int count = source.images().size();
        try {
            String answer = chat.complete(PROMPT.formatted(language.getDisplayLanguage(Locale.ENGLISH)),
                    OpenRouterRecipeReader.parts(source), TIME_LIMIT);
            return parse(answer, count);
        } catch (RecipeReaderException exception) {
            log.warn("Could not group recipe photos: {}", exception.reason(), exception);
            if (exception.reason() == RecipeReaderException.Reason.DAILY_LIMIT) {
                quota.recordProviderLimit(userId);
            }
            return separate(count);
        }
    }

    private static RecipePhotoGroups parse(String answer, int count) {
        Set<Integer> left = new TreeSet<>(IntStream.range(0, count).boxed().toList());
        List<RecipePhotoGroups.Group> groups = new ArrayList<>();
        for (JsonNode recipe : ExtractedRecipeParser.readObject(answer).path("recipes")) {
            List<Integer> photos = new ArrayList<>();
            for (JsonNode image : recipe.path("images")) {
                int photo = image.asInt(0) - 1;
                if (left.remove(photo)) {
                    photos.add(photo);
                }
            }
            if (!photos.isEmpty()) {
                groups.add(new RecipePhotoGroups.Group(name(recipe), photos.stream().sorted().toList()));
            }
        }
        left.forEach(photo -> groups.add(new RecipePhotoGroups.Group(null, List.of(photo))));
        return new RecipePhotoGroups(groups.stream()
                .sorted((first, second) -> Integer.compare(first.photos().getFirst(), second.photos().getFirst()))
                .toList());
    }

    private static String name(JsonNode recipe) {
        String name = recipe.path("name").asString("").trim();
        if (name.isEmpty()) {
            return null;
        }
        return name.length() > MAX_NAME_LENGTH ? name.substring(0, MAX_NAME_LENGTH).trim() : name;
    }

    private static RecipePhotoGroups separate(int count) {
        return new RecipePhotoGroups(IntStream.range(0, count)
                .mapToObj(photo -> new RecipePhotoGroups.Group(null, List.of(photo)))
                .toList());
    }
}
