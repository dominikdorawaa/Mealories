package com.mealories.server.recipeimport;

import com.mealories.server.TestcontainersConfiguration;
import com.mealories.server.auth.ClerkTokens;
import com.mealories.server.off.OffLookupService;
import com.mealories.server.product.MeasureKindRepository;
import com.mealories.server.product.Product;
import com.mealories.server.recipe.CookingAppliance;
import com.mealories.server.recipe.OvenMode;
import com.mealories.server.recipe.RecipeImageStorage;
import com.mealories.server.recipe.RecipeImageType;
import com.mealories.server.recipe.RecipeStep;
import com.mealories.server.user.User;
import com.mealories.server.user.UserRepository;
import com.mealories.server.user.UserRole;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "recipe-import.app-daily-limit=100000")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class RecipeImportIntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 0, 0};
    private static final String JOBS = "/api/recipe-imports/jobs";
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private MeasureKindRepository measureKinds;

    @MockitoBean
    private RecipeReader reader;

    @MockitoBean
    private RecipeImageStorage storage;

    @Autowired
    private RecipeImportAttemptRepository attempts;

    @MockitoSpyBean
    private IngredientMatcher matcher;

    @MockitoBean
    private OpenRouterChat chat;

    @MockitoBean
    private OffLookupService offLookupService;

    @AfterEach
    void clearAttempts() {
        attempts.deleteAll();
    }

    private User saveUser() {
        User user = new User();
        user.setEmail("importer-" + UUID.randomUUID() + "@example.com");
        user.setRole(UserRole.USER);
        return userRepository.save(user);
    }

    private String bearer(User user) {
        return "Bearer " + ClerkTokens.forUser(user);
    }

    private static ExtractedRecipe omelette(int dishPhoto) {
        return new ExtractedRecipe("Omlet", 2, 15, 180, 25, OvenMode.FAN, CookingAppliance.OVEN, List.of(
                new ExtractedIngredient("Jajka", "Jajko", 3, "piece", 150.0, "Omlet"),
                new ExtractedIngredient("Pasta xqzv", "xqzvxqzv", 1, "tbsp", 18.0, "Do podania")),
                List.of(new RecipeStep(null, "Roztrzep jajka.")), dishPhoto);
    }

    private MockMultipartHttpServletRequestBuilder importText(User user, String text) {
        MockMultipartHttpServletRequestBuilder request = multipart(JOBS);
        request.param("text", text).header(HttpHeaders.AUTHORIZATION, bearer(user));
        return request;
    }

    private MockMultipartHttpServletRequestBuilder importPhotos(User user, MockMultipartFile... photos) {
        MockMultipartHttpServletRequestBuilder request = multipart(JOBS);
        for (MockMultipartFile photo : photos) {
            request.file(photo);
        }
        request.header(HttpHeaders.AUTHORIZATION, bearer(user));
        return request;
    }

    private ResultActions finished(User user, MockMultipartHttpServletRequestBuilder request) throws Exception {
        MvcResult submitted = mockMvc.perform(request).andExpect(status().isAccepted()).andReturn();
        String id = JSON.readTree(submitted.getResponse().getContentAsString()).path("id").asString();
        long until = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (System.nanoTime() < until) {
            MvcResult result = mockMvc.perform(get(JOBS + "/" + id).header(HttpHeaders.AUTHORIZATION, bearer(user)))
                    .andReturn();
            JsonNode body = JSON.readTree(result.getResponse().getContentAsString());
            String status = body.path("status").asString();
            if ("READY".equals(status) || "FAILED".equals(status)) {
                return mockMvc.perform(get(JOBS + "/" + id).header(HttpHeaders.AUTHORIZATION, bearer(user)));
            }
            Thread.sleep(20);
        }
        throw new AssertionError("Import " + id + " did not finish");
    }

    private void dismiss(User user, ResultActions job) throws Exception {
        String id = JSON.readTree(job.andReturn().getResponse().getContentAsString()).path("id").asString();
        mockMvc.perform(delete(JOBS + "/" + id + "/recipes/0").header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isNoContent());
    }

    private ResultActions quota(User user) throws Exception {
        return mockMvc.perform(get("/api/recipe-imports/quota").header(HttpHeaders.AUTHORIZATION, bearer(user)));
    }

    @Test
    void returnsVariantsOfMatchedProducts() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(0)));
        Product egg = new Product();
        egg.setName("Jajko L");
        doReturn(List.of(
                new ImportedIngredient("Jajka", 3, "piece", null, false, "Jajko",
                        List.of(new ImportedVariant("M", 3, "piece", egg), new ImportedVariant("L", 180, "g", egg))),
                new ImportedIngredient("Pasta xqzv", 1, "tbsp", null, false, "xqzvxqzv", null)))
                .when(matcher).match(any(), anyString(), any(), any());

        finished(user, importText(user, "Omlet"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[0].variants[1].label").value("L"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[0].variants[1].amount").value(180.0))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[0].variants[1].unit").value("g"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[0].variants[1].product.name").value("Jajko L"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].variants").isEmpty());
    }

    @Test
    void importsRecipeFromTextAndMatchesProducts() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(0)));

        finished(user, importText(user, "Omlet z 3 jajek"))
                .andExpect(jsonPath("$.recipes[0].recipe.name").value("Omlet"))
                .andExpect(jsonPath("$.recipes[0].recipe.portions").value(2.0))
                .andExpect(jsonPath("$.recipes[0].recipe.prep_time").value(15))
                .andExpect(jsonPath("$.recipes[0].recipe.oven_temperature").value(180))
                .andExpect(jsonPath("$.recipes[0].recipe.oven_time").value(25))
                .andExpect(jsonPath("$.recipes[0].recipe.oven_mode").value("FAN"))
                .andExpect(jsonPath("$.recipes[0].recipe.appliance").value("OVEN"))
                .andExpect(jsonPath("$.recipes[0].recipe.steps[0].text").value("Roztrzep jajka."))
                .andExpect(jsonPath("$.recipes[0].recipe.image_url").value(nullValue()))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[0].name").value("Jajka"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[0].product.name").value("Jajko"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[0].section").value("Omlet"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].name").value("Pasta xqzv"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].section").value("Do podania"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].amount").value(1.0))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].unit").value("tbsp"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].product").value(nullValue()));
        quota(user)
                .andExpect(jsonPath("$.remaining").value(14))
                .andExpect(jsonPath("$.limit").value(15));

        ArgumentCaptor<ImportSource> source = ArgumentCaptor.forClass(ImportSource.class);
        verify(reader).read(source.capture(), eq(Locale.forLanguageTag("pl")));
        assertThat(source.getValue().text()).isEqualTo("Omlet z 3 jajek");
        assertThat(source.getValue().hasImage()).isFalse();
        ArgumentCaptor<ProviderRequests> requests = ArgumentCaptor.forClass(ProviderRequests.class);
        verify(matcher).match(any(), anyString(), any(), requests.capture());
        assertThat(requests.getValue().timeLeft())
                .isPositive()
                .isLessThanOrEqualTo(Duration.ofSeconds(45));
    }

    @Test
    void estimatesUnknownIngredientsAndCountsTheExtraAiRequests() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(0), omelette(0)));
        when(chat.configured()).thenReturn(true);
        when(chat.complete(anyString(), any(), any())).thenReturn("{\"ingredients\": [{\"id\": 0, \"product\": 1, "
                + "\"amount\": 3, \"unit\": \"piece\"}, {\"id\": 1, \"estimate\": {\"name\": \"Pasta xqzv\", "
                + "\"kcal\": 210, \"protein\": 4, \"fat\": 1.5, \"carbs\": 45, \"measures\": {\"tbsp\": 18}, "
                + "\"amount\": 1, \"unit\": \"tbsp\"}}, {\"id\": 2, \"product\": 1}, {\"id\": 3}]}");
        when(offLookupService.search(anyString())).thenReturn(List.of());

        finished(user, importText(user, "Dwa omlety"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[0].product.name").value("Jajko"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[0].estimated").value(false))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].estimated").value(true))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].search").value("xqzvxqzv"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].product.id").value(nullValue()))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].product.kcal").value(210.0))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].product.measures[?(@.code=='tbsp')].base_amount")
                        .value(18.0))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[1].amount").value(1.0))
                .andExpect(jsonPath("$.recipes[1].recipe.ingredients[0].product.name").value("Jajko"))
                .andExpect(jsonPath("$.recipes[1].recipe.ingredients[1].product").value(nullValue()));

        verify(chat, times(1)).complete(anyString(), any(), any());
        assertThat(attempts.findAll()).extracting(RecipeImportAttempt::getStatus)
                .containsExactlyInAnyOrder(ImportAttemptStatus.SUCCEEDED, ImportAttemptStatus.EXTRA_REQUEST,
                        ImportAttemptStatus.EXTRA_RECIPE);
    }

    @Test
    void keepsProductMeasuresAfterAnotherRecipeIsDismissed() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(0), omelette(0)));
        Product egg = new Product();
        egg.setName("Jajko");
        egg.setUnit("100g");
        egg.addMeasure(measureKinds.findById("piece").orElseThrow(), 56);
        ImportedIngredient eggs = new ImportedIngredient("Jajka", 3, "piece", egg, false, "Jajko", null);
        doReturn(List.of(eggs, eggs, eggs, eggs)).when(matcher).match(any(), anyString(), any(), any());
        ResultActions job = finished(user, importText(user, "Dwa omlety"));
        String id = JSON.readTree(job.andReturn().getResponse().getContentAsString()).path("id").asString();

        dismiss(user, job);

        mockMvc.perform(get(JOBS + "/" + id).header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(jsonPath("$.recipes.length()").value(1))
                .andExpect(jsonPath("$.recipes[0].index").value(1))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[0].product.measures[?(@.code=='piece')].base_amount")
                        .value(56.0));
    }

    @Test
    void closesImportsForTheDayWhenMatchingHitsTheProviderLimit() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(0)));
        when(chat.configured()).thenReturn(true);
        when(chat.complete(anyString(), any(), any()))
                .thenThrow(new RecipeReaderException(RecipeReaderException.Reason.DAILY_LIMIT, "limit"));

        finished(user, importText(user, "Omlet"))
                .andExpect(jsonPath("$.recipes[0].recipe.ingredients[0].product.name").value("Jajko"));
        quota(user).andExpect(jsonPath("$.available").value(false));
    }

    @Test
    void readsRecipeInTheLanguageOfTheRequest() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(0)));

        finished(user, importText(user, "Omelette").header(HttpHeaders.ACCEPT_LANGUAGE, "en"));

        verify(reader).read(any(), eq(Locale.ENGLISH));
    }

    @Test
    void keepsDishPhotoAsRecipeImage() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(1)));
        when(storage.store(anyString(), any(), anyString())).thenReturn("https://cdn.example.com/dish.png");

        finished(user, multipart(JOBS)
                        .file(new MockMultipartFile("files", "dish.png", "image/png", PNG))
                        .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(jsonPath("$.recipes[0].recipe.image_url").value("https://cdn.example.com/dish.png"));

        ArgumentCaptor<String> path = ArgumentCaptor.forClass(String.class);
        verify(storage).store(path.capture(), eq(PNG), eq("image/png"));
        assertThat(path.getValue()).matches(user.getId() + "/[0-9a-f-]{36}\\.png");
        ArgumentCaptor<ImportSource> source = ArgumentCaptor.forClass(ImportSource.class);
        verify(reader).read(source.capture(), any());
        assertThat(source.getValue().images()).singleElement().satisfies(image -> {
            assertThat(image.content()).isEqualTo(PNG);
            assertThat(image.type()).isEqualTo(RecipeImageType.PNG);
        });
    }

    @Test
    void readsSeveralPhotosTogetherAndKeepsTheDishPhoto() throws Exception {
        User user = saveUser();
        byte[] dish = Arrays.copyOf(PNG, PNG.length + 1);
        when(reader.read(any(), any())).thenReturn(List.of(omelette(2)));
        when(storage.store(anyString(), any(), anyString())).thenReturn("https://cdn.example.com/dish.png");

        finished(user, multipart(JOBS)
                        .file(new MockMultipartFile("files", "page.png", "image/png", PNG))
                        .file(new MockMultipartFile("files", "dish.png", "image/png", dish))
                        .file(new MockMultipartFile("files", "empty.png", "image/png", new byte[0]))
                        .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(jsonPath("$.recipes[0].recipe.image_url").value("https://cdn.example.com/dish.png"));

        verify(storage).store(anyString(), eq(dish), eq("image/png"));
        ArgumentCaptor<ImportSource> source = ArgumentCaptor.forClass(ImportSource.class);
        verify(reader).read(source.capture(), any());
        assertThat(source.getValue().images()).hasSize(2);
    }

    @Test
    void ignoresDishPhotoNumberOutsideTheSentPhotos() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(2)));

        finished(user, multipart(JOBS)
                        .file(new MockMultipartFile("files", "dish.png", "image/png", PNG))
                        .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(jsonPath("$.recipes[0].recipe.image_url").value(nullValue()));

        verify(storage, never()).store(anyString(), any(), anyString());
    }

    @Test
    void rejectsTooManyPhotos() throws Exception {
        User user = saveUser();
        MockMultipartHttpServletRequestBuilder request = multipart(JOBS);
        for (int index = 0; index <= RecipeImportService.MAX_IMAGES; index++) {
            request.file(new MockMultipartFile("files", "page.png", "image/png", PNG));
        }

        mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Jeden przepis może mieć maksymalnie 5 zdjęć."));
        verify(reader, never()).read(any(), any());
    }

    @Test
    void rejectsPhotosThatAreTooLargeTogether() throws Exception {
        User user = saveUser();
        MockMultipartHttpServletRequestBuilder request = multipart(JOBS);
        for (int index = 0; index < 3; index++) {
            request.file(new MockMultipartFile("files", "page.png", "image/png", Arrays.copyOf(PNG, 4 * 1024 * 1024)));
        }

        mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.error").value("Zdjęcia są razem za duże. Maksymalny łączny rozmiar to 10 MB."));
        verify(reader, never()).read(any(), any());
    }

    @Test
    void skipsPhotoWhenItCannotBeStored() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(1)));
        when(storage.store(anyString(), any(), anyString())).thenThrow(new IllegalStateException("storage down"));

        finished(user, multipart(JOBS)
                        .file(new MockMultipartFile("files", "dish.png", "image/png", PNG))
                        .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(jsonPath("$.recipes[0].recipe.image_url").value(nullValue()));
    }

    @Test
    void doesNotStoreTextImportAsPhotoOrPhotoForSeveralRecipes() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(1)));

        finished(user, importText(user, "Omlet"))
                .andExpect(jsonPath("$.recipes[0].recipe.image_url").value(nullValue()));

        when(reader.read(any(), any())).thenReturn(List.of(omelette(1), omelette(1)));
        finished(user, multipart(JOBS)
                        .file(new MockMultipartFile("files", "dish.png", "image/png", PNG))
                        .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(jsonPath("$.recipes.length()").value(2))
                .andExpect(jsonPath("$.recipes[0].recipe.image_url").value(nullValue()));

        verify(storage, never()).store(anyString(), any(), anyString());
    }

    @Test
    void doesNotCountImportWithoutRecipe() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of());

        finished(user, importText(user, "Zdjęcie kota"))
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.error").value("Nie znaleźliśmy tu przepisu. Spróbuj z innym zdjęciem albo tekstem."));

        quota(user)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remaining").value(15))
                .andExpect(jsonPath("$.available").value(true))
                .andExpect(jsonPath("$.resets_at").isString());
    }

    @Test
    void countsEveryFoundRecipeTowardsTheDailyLimit() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(0), omelette(0)))
                .thenReturn(Collections.nCopies(14, omelette(0)));

        finished(user, importText(user, "Dwa omlety"));
        quota(user).andExpect(jsonPath("$.remaining").value(13));
        finished(user, importText(user, "Książka")).andExpect(jsonPath("$.recipes", hasSize(14)));
        quota(user).andExpect(jsonPath("$.remaining").value(0));

        mockMvc.perform(importText(user, "Omlet"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error").value("Wykorzystano dzisiejsze importy."));
    }

    @Test
    void reportsBusyProviderWithoutCountingImport() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any()))
                .thenThrow(new RecipeReaderException(RecipeReaderException.Reason.BUSY, "busy"));

        finished(user, importText(user, "Omlet"))
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.error").value("Import jest chwilowo przeciążony. Spróbuj za chwilę."));
        quota(user)
                .andExpect(jsonPath("$.remaining").value(15));
    }

    @Test
    void doesNotCountBusyProviderTowardsTheSharedLimit() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any()))
                .thenThrow(new RecipeReaderException(RecipeReaderException.Reason.BUSY, "busy"));

        finished(user, importText(user, "Omlet")).andExpect(jsonPath("$.status").value("FAILED"));

        assertThat(attempts.findAll()).extracting(RecipeImportAttempt::getStatus)
                .containsExactly(ImportAttemptStatus.PROVIDER_REJECTED);
    }

    @Test
    void stopsUserAfterTooManyFailedAttempts() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of());
        for (int i = 0; i < 10; i++) {
            finished(user, importText(user, "Kot")).andExpect(jsonPath("$.status").value("FAILED"));
        }

        mockMvc.perform(importText(user, "Kot"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error").value("Za dużo nieudanych prób na dziś. Spróbuj jutro."));
        verify(reader, times(10)).read(any(), any());
    }

    @Test
    void countsImportAsFailedWhenMatchingBreaks() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any())).thenReturn(List.of(omelette(0)));
        doThrow(new IllegalStateException("search down")).when(matcher).match(any(), anyString(), any(), any());

        finished(user, importText(user, "Zupa")).andExpect(jsonPath("$.status").value("FAILED"));

        assertThat(attempts.findAll()).extracting(RecipeImportAttempt::getStatus)
                .containsExactly(ImportAttemptStatus.FAILED);
        quota(user)
                .andExpect(jsonPath("$.remaining").value(15));
    }

    @Test
    void reportsFailedReading() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any()))
                .thenThrow(new RecipeReaderException(RecipeReaderException.Reason.FAILED, "broken"));

        finished(user, importText(user, "Omlet"))
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.error").value("Nie udało się odczytać przepisu. Spróbuj ponownie."));
    }

    @Test
    void reportsMissingConfiguration() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any()))
                .thenThrow(new RecipeReaderException(RecipeReaderException.Reason.NOT_CONFIGURED, "no key"));

        finished(user, importText(user, "Omlet"))
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.error").value("Import przepisów jest niedostępny."));
    }

    @Test
    void closesImportForTodayWhenProviderLimitIsReached() throws Exception {
        User user = saveUser();
        when(reader.read(any(), any()))
                .thenThrow(new RecipeReaderException(RecipeReaderException.Reason.DAILY_LIMIT, "limit"));

        finished(user, importText(user, "Omlet"))
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.error").value("Import jest dziś niedostępny. Spróbuj jutro."));
        quota(user)
                .andExpect(jsonPath("$.available").value(false));
        mockMvc.perform(importText(user, "Omlet"))
                .andExpect(status().isServiceUnavailable());

        verify(reader).read(any(), any());
    }

    @Test
    void rejectsMissingSource() throws Exception {
        User user = saveUser();

        mockMvc.perform(importText(user, "   "))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Dodaj zdjęcie albo wklej tekst przepisu."));
        mockMvc.perform(multipart(JOBS)
                        .file(new MockMultipartFile("files", "empty.png", "image/png", new byte[0]))
                        .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isBadRequest());
        verify(reader, never()).read(any(), any());
    }

    @Test
    void rejectsTooLongText() throws Exception {
        User user = saveUser();

        mockMvc.perform(importText(user, "a".repeat(RecipeImportService.MAX_TEXT_LENGTH + 1)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Tekst przepisu jest za długi. Maksymalnie 20 000 znaków."));
    }

    @Test
    void rejectsUnsupportedAndTooLargeImages() throws Exception {
        User user = saveUser();

        mockMvc.perform(multipart(JOBS)
                        .file(new MockMultipartFile("files", "doc.gif", "image/gif", "GIF89a".getBytes()))
                        .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isUnsupportedMediaType());

        byte[] large = new byte[(int) RecipeImportService.MAX_IMAGE_BYTES + 1];
        System.arraycopy(PNG, 0, large, 0, PNG.length);
        mockMvc.perform(multipart(JOBS)
                        .file(new MockMultipartFile("files", "big.png", "image/png", large))
                        .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isPayloadTooLarge());
        verify(reader, never()).read(any(), any());
    }

    @Test
    void doesNotImportWhileTheRequestWaits() throws Exception {
        User user = saveUser();

        mockMvc.perform(multipart("/api/recipe-imports").param("text", "Omlet")
                        .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isNotFound());

        verify(reader, never()).read(any(), any());
    }

    @Test
    void requiresSignedInUser() throws Exception {
        mockMvc.perform(multipart(JOBS).param("text", "Omlet"))
                .andExpect(status().is4xxClientError());
        mockMvc.perform(get("/api/recipe-imports/quota"))
                .andExpect(status().is4xxClientError());
    }
}
