package com.mealories.server.user;

import com.mealories.server.TestcontainersConfiguration;
import com.mealories.server.auth.ClerkTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.UUID;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AppLanguageIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    private static String newAccountToken() {
        String id = UUID.randomUUID().toString();
        return ClerkTokens.token("user_" + id).email("language-" + id + "@example.com", true).build();
    }

    private String existingAccountToken() {
        User user = new User();
        user.setEmail("language-" + UUID.randomUUID() + "@example.com");
        userRepository.save(user);
        return ClerkTokens.forUser(user);
    }

    private ResultActions send(String token, MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON));
    }

    private ResultActions me(String token, String deviceLanguage) throws Exception {
        return send(token, get("/api/auth/me").header(HttpHeaders.ACCEPT_LANGUAGE, deviceLanguage))
                .andExpect(status().isOk());
    }

    private ResultActions save(String token, String body) throws Exception {
        return send(token, put("/api/account/language").content(body));
    }

    @Test
    void newAccountKeepsTheLanguageItWasCreatedIn() throws Exception {
        String token = newAccountToken();

        me(token, "en").andExpect(jsonPath("$.language").value("en"));
        me(token, "pl").andExpect(jsonPath("$.language").value("en"));
    }

    @Test
    void newAccountCreatedWithoutALanguageHasNone() throws Exception {
        send(newAccountToken(), get("/api/auth/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.language").value(nullValue()));
    }

    @Test
    void existingAccountGetsNoLanguageFromSigningIn() throws Exception {
        String token = existingAccountToken();

        me(token, "en").andExpect(jsonPath("$.language").value(nullValue()));
        me(token, "en").andExpect(jsonPath("$.language").value(nullValue()));
    }

    @Test
    void savesTheChosenLanguageOnTheAccount() throws Exception {
        String token = existingAccountToken();

        save(token, "{\"language\":\"en\"}").andExpect(status().isNoContent());

        me(token, "pl").andExpect(jsonPath("$.language").value("en"));
    }

    @Test
    void refusesALanguageTheAppDoesNotHave() throws Exception {
        String token = existingAccountToken();

        save(token, "{\"language\":\"de\"}").andExpect(status().isBadRequest());
        save(token, "{}").andExpect(status().isBadRequest());

        me(token, "pl").andExpect(jsonPath("$.language").value(nullValue()));
    }

    @Test
    void doesNotSaveALanguageWithoutSigningIn() throws Exception {
        mockMvc.perform(put("/api/account/language").contentType(MediaType.APPLICATION_JSON).content("{\"language\":\"en\"}"))
                .andExpect(status().isUnauthorized());
    }
}
