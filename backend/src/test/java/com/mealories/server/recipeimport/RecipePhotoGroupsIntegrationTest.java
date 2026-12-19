package com.mealories.server.recipeimport;

import com.mealories.server.TestcontainersConfiguration;
import com.mealories.server.auth.ClerkTokens;
import com.mealories.server.user.User;
import com.mealories.server.user.UserRepository;
import com.mealories.server.user.UserRole;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import java.time.Instant;
import java.util.Arrays;
import java.util.Collections;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "recipe-import.app-daily-limit=100000")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class RecipePhotoGroupsIntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 0, 0};

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RecipeImportAttemptRepository attempts;

    @MockitoBean
    private OpenRouterChat chat;

    @AfterEach
    void clearAttempts() {
        attempts.deleteAll();
    }

    @Test
    void groupsPhotosByRecipeWithoutUsingImports() throws Exception {
        User user = saveUser();
        answer("""
                {"recipes": [{"name": "Sernik", "images": [1, 3]}, {"name": "Zupa", "images": [2]}]}""");

        group(user, 3)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups", hasSize(2)))
                .andExpect(jsonPath("$.groups[0].name").value("Sernik"))
                .andExpect(jsonPath("$.groups[0].photos", contains(0, 2)))
                .andExpect(jsonPath("$.groups[1].name").value("Zupa"))
                .andExpect(jsonPath("$.groups[1].photos", contains(1)));

        mockMvc.perform(get("/api/recipe-imports/quota").header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(jsonPath("$.remaining").value(15));
        assertThat(attempts.findAll()).extracting(RecipeImportAttempt::getStatus)
                .containsExactly(ImportAttemptStatus.PHOTO_GROUPING);
        verify(chat).complete(argThat(prompt -> prompt.contains("Polish")), any(), any());
    }

    @Test
    void keepsEveryPhotoExactlyOnceWhenTheAnswerIsWrong() throws Exception {
        answer("""
                {"recipes": [{"name": " ", "images": [2, 2, 9, 0, "x"]}, {"name": "Copy", "images": [2]}]}""");

        group(saveUser(), 3)
                .andExpect(jsonPath("$.groups", hasSize(3)))
                .andExpect(jsonPath("$.groups[0].photos", contains(0)))
                .andExpect(jsonPath("$.groups[0].name").value(nullValue()))
                .andExpect(jsonPath("$.groups[1].photos", contains(1)))
                .andExpect(jsonPath("$.groups[2].photos", contains(2)));
    }

    @Test
    void treatsEveryPhotoAsItsOwnRecipeWhenTheProviderFails() throws Exception {
        User user = saveUser();
        when(chat.complete(any(), any(), any()))
                .thenThrow(new RecipeReaderException(RecipeReaderException.Reason.BUSY, "busy"));

        group(user, 2)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups", hasSize(2)))
                .andExpect(jsonPath("$.groups[1].photos", contains(1)));
    }

    @Test
    void doesNotAskTheProviderAboutOnePhotoOrAfterTheGroupingLimit() throws Exception {
        User user = saveUser();
        group(user, 1).andExpect(jsonPath("$.groups[0].photos", contains(0)));
        attempts.saveAll(Collections.nCopies(20, ImportAttemptStatus.PHOTO_GROUPING).stream()
                .map(status -> new RecipeImportAttempt(user.getId(), status, Instant.now()))
                .toList());

        group(user, 2).andExpect(status().isOk()).andExpect(jsonPath("$.groups", hasSize(2)));

        verifyNoInteractions(chat);
    }

    @Test
    void closesImportsForTheDayWhenTheProviderLimitIsReached() throws Exception {
        User user = saveUser();
        when(chat.complete(any(), any(), any()))
                .thenThrow(new RecipeReaderException(RecipeReaderException.Reason.DAILY_LIMIT, "limit"));

        group(user, 2).andExpect(status().isOk()).andExpect(jsonPath("$.groups", hasSize(2)));
        group(user, 2)
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error").value("Import jest dziś niedostępny. Spróbuj jutro."));
    }

    @Test
    void rejectsMissingTooManyAndUnsupportedPhotos() throws Exception {
        User user = saveUser();

        group(user, 0).andExpect(status().isBadRequest());
        group(user, 11)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Możesz dodać maksymalnie 10 zdjęć naraz."));
        mockMvc.perform(multipart("/api/recipe-imports/photo-groups")
                        .file(new MockMultipartFile("files", "a.gif", "image/gif", new byte[]{1, 2, 3}))
                        .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isUnsupportedMediaType());
    }

    private void answer(String content) {
        when(chat.complete(any(), any(), any())).thenReturn(content);
    }

    private ResultActions group(User user, int count) throws Exception {
        MockMultipartHttpServletRequestBuilder request = multipart("/api/recipe-imports/photo-groups");
        for (int index = 0; index < count; index++) {
            request.file(new MockMultipartFile("files", "photo.png", "image/png", Arrays.copyOf(PNG, 64)));
        }
        request.header(HttpHeaders.AUTHORIZATION, bearer(user));
        return mockMvc.perform(request);
    }

    private User saveUser() {
        User user = new User();
        user.setEmail("grouping-" + UUID.randomUUID() + "@example.com");
        user.setRole(UserRole.USER);
        return userRepository.save(user);
    }

    private static String bearer(User user) {
        return "Bearer " + ClerkTokens.forUser(user);
    }
}
