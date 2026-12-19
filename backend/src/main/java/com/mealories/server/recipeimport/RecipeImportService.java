package com.mealories.server.recipeimport;

import com.mealories.server.handler.ApiException;
import com.mealories.server.recipe.RecipeImageStorage;
import com.mealories.server.recipe.RecipeImageType;
import com.mealories.server.user.UserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.time.Duration;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Slf4j
@Service
@RequiredArgsConstructor
public class RecipeImportService {

    static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024;
    static final long MAX_TOTAL_IMAGE_BYTES = 10L * 1024 * 1024;
    static final int MAX_IMAGES = 5;
    static final int MAX_TEXT_LENGTH = 20_000;
    static final String SOURCE_MISSING = "recipe-import.source-missing";
    static final String TEXT_TOO_LONG = "recipe-import.text-too-long";
    static final String IMAGE_TOO_LARGE = "recipe-import.image-too-large";
    static final String IMAGES_TOO_LARGE = "recipe-import.images-too-large";
    static final String TOO_MANY_IMAGES = "recipe-import.too-many-images";
    static final String IMAGE_UNSUPPORTED = "recipe-import.image-unsupported";
    static final String NO_RECIPE = "recipe-import.no-recipe";
    static final String BUSY = "recipe-import.busy";
    static final String FAILED = "recipe-import.failed";
    static final String TOO_LONG = "recipe-import.too-long";
    static final String NOT_CONFIGURED = "recipe-import.not-configured";

    record Failure(ImportAttemptStatus outcome, String messageKey) {
    }

    private final UserService userService;
    private final RecipeImportQuota quota;
    private final RecipeReader reader;
    private final IngredientMatcher matcher;
    private final RecipeImageStorage storage;
    private final WebRecipeSource webSource;

    public ImportQuotaStatus quota(String email) {
        return quota.status(userService.requireUser(email).getId());
    }

    List<ImportedRecipe> importWith(ImportSource source, UUID userId, String email, long deadline, Locale language,
                                    Runnable matching) {
        CompletableFuture<Optional<ImportSource.Image>> webPhoto = download(source.photo(), deadline);
        List<ExtractedRecipe> extracted = reader.read(source, language);
        if (extracted.isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, source.noRecipeKey());
        }
        matching.run();
        List<ExtractedIngredient> allIngredients = extracted.stream()
                .flatMap(recipe -> recipe.ingredients().stream())
                .toList();
        Iterator<ImportedIngredient> matched = matcher.match(allIngredients, email, language,
                providerRequests(userId, deadline)).iterator();
        List<ImportedRecipe> recipes = extracted.stream()
                .map(recipe -> new ImportedRecipe(recipe.name(), recipe.portions(), recipe.prepTime(),
                        recipe.ovenTemperature(), recipe.ovenTime(), recipe.ovenMode(), recipe.appliance(),
                        recipe.ingredients().stream().map(ingredient -> matched.next()).toList(),
                        recipe.steps(), null, source.sourceUrl()))
                .toList();
        if (recipes.size() != 1) {
            return recipes;
        }
        int dishPhoto = extracted.getFirst().dishPhoto();
        Optional<ImportSource.Image> photo = !source.documentPages() && dishPhoto >= 1
                && dishPhoto <= source.images().size()
                ? Optional.of(source.images().get(dishPhoto - 1))
                : downloaded(webPhoto, deadline);
        return photo.map(image -> List.of(recipes.getFirst().withImageUrl(storePhoto(image, userId))))
                .orElse(recipes);
    }

    private CompletableFuture<Optional<ImportSource.Image>> download(URI photo, long deadline) {
        if (photo == null) {
            return CompletableFuture.completedFuture(Optional.empty());
        }
        return CompletableFuture.supplyAsync(() -> webSource.photo(photo, timeLeft(deadline)),
                command -> Thread.ofVirtual().name("recipe-photo").start(command));
    }

    private static Optional<ImportSource.Image> downloaded(CompletableFuture<Optional<ImportSource.Image>> photo,
                                                           long deadline) {
        try {
            return photo.get(Math.max(0, deadline - System.nanoTime()), TimeUnit.NANOSECONDS);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (ExecutionException | TimeoutException exception) {
            return Optional.empty();
        }
    }

    private static Duration timeLeft(long deadline) {
        return Duration.ofNanos(deadline - System.nanoTime());
    }

    private ProviderRequests providerRequests(UUID userId, long deadline) {
        return new ProviderRequests() {
            @Override
            public boolean reserve() {
                return quota.useExtraRequest(userId);
            }

            @Override
            public void dailyLimitReached() {
                quota.recordProviderLimit(userId);
            }

            @Override
            public Duration timeLeft() {
                return RecipeImportService.timeLeft(deadline);
            }
        };
    }

    static Failure failure(RecipeReaderException.Reason reason) {
        return switch (reason) {
            case NOT_CONFIGURED -> new Failure(ImportAttemptStatus.PROVIDER_REJECTED, NOT_CONFIGURED);
            case DAILY_LIMIT -> new Failure(ImportAttemptStatus.PROVIDER_LIMIT, RecipeImportQuota.UNAVAILABLE_TODAY);
            case BUSY -> new Failure(ImportAttemptStatus.PROVIDER_REJECTED, BUSY);
            case TOO_LONG -> new Failure(ImportAttemptStatus.FAILED, TOO_LONG);
            case FAILED -> new Failure(ImportAttemptStatus.FAILED, FAILED);
        };
    }

    static ImportSource source(List<MultipartFile> files, String text) {
        String trimmed = text == null ? "" : text.trim();
        if (trimmed.length() > MAX_TEXT_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, TEXT_TOO_LONG);
        }
        List<ImportSource.Image> images = files == null ? List.of() : files.stream()
                .filter(file -> file != null && !file.isEmpty())
                .map(RecipeImportService::image)
                .toList();
        if (images.isEmpty() && trimmed.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, SOURCE_MISSING);
        }
        return new ImportSource(trimmed, images);
    }

    static void checkPhotos(List<MultipartFile> images) {
        checkPhotos(images, MAX_IMAGES, TOO_MANY_IMAGES);
    }

    static void checkPhotos(List<MultipartFile> images, int maxImages, String tooManyImages) {
        if (images == null) {
            return;
        }
        if (images.stream().filter(image -> !image.isEmpty()).count() > maxImages) {
            throw new ApiException(HttpStatus.BAD_REQUEST, tooManyImages);
        }
        if (images.stream().anyMatch(image -> image.getSize() > MAX_IMAGE_BYTES)) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, IMAGE_TOO_LARGE);
        }
        if (images.stream().mapToLong(MultipartFile::getSize).sum() > MAX_TOTAL_IMAGE_BYTES) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, IMAGES_TOO_LARGE);
        }
    }

    private static ImportSource.Image image(MultipartFile file) {
        byte[] content = read(file);
        RecipeImageType type = RecipeImageType.detect(content)
                .orElseThrow(() -> new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, IMAGE_UNSUPPORTED));
        return new ImportSource.Image(content, type);
    }

    private String storePhoto(ImportSource.Image image, UUID userId) {
        RecipeImageType type = image.type();
        try {
            return storage.store(userId + "/" + UUID.randomUUID() + "." + type.extension(), image.content(),
                    type.contentType());
        } catch (RuntimeException exception) {
            log.warn("Could not keep the imported dish photo", exception);
            return null;
        }
    }

    private static byte[] read(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException exception) {
            throw new ApiException(HttpStatus.BAD_REQUEST, SOURCE_MISSING);
        }
    }
}
