package com.mealories.server.user;

import com.jayway.jsonpath.JsonPath;
import com.mealories.server.TestcontainersConfiguration;
import com.mealories.server.auth.ClerkTokens;
import org.junit.jupiter.api.BeforeEach;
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

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class FeatureTipsIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    private String token;

    @BeforeEach
    void saveUser() {
        User user = new User();
        user.setEmail("tips-" + UUID.randomUUID() + "@example.com");
        userRepository.save(user);
        token = ClerkTokens.forUser(user);
    }

    private ResultActions send(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON));
    }

    @Test
    void startsWithNoSeenTips() throws Exception {
        send(get("/api/profile"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seen_tips", hasSize(0)));
    }

    @Test
    void remembersEverySeenTipOnce() throws Exception {
        send(put("/api/profile/seen-tips/plan-copy-day")).andExpect(status().isOk());
        send(put("/api/profile/seen-tips/plan-copy-day")).andExpect(status().isOk());
        send(put("/api/profile/seen-tips/add-food-scan"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seen_tips", containsInAnyOrder("plan-copy-day", "add-food-scan")));

        send(get("/api/profile"))
                .andExpect(jsonPath("$.seen_tips", containsInAnyOrder("plan-copy-day", "add-food-scan")));
    }

    @Test
    void keepsBothTipsSeenAtTheSameTimeOnTwoDevices() throws Exception {
        send(get("/api/profile")).andExpect(status().isOk());
        CompletableFuture<Void> first = seenInBackground("plan-copy-day");
        CompletableFuture<Void> second = seenInBackground("add-food-scan");
        CompletableFuture.allOf(first, second).join();

        send(get("/api/profile"))
                .andExpect(jsonPath("$.seen_tips", containsInAnyOrder("plan-copy-day", "add-food-scan")));
    }

    @Test
    void showsAllTipsAgainAfterAReset() throws Exception {
        send(put("/api/profile/seen-tips/plan-copy-day")).andExpect(status().isOk());

        send(delete("/api/profile/seen-tips"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seen_tips", hasSize(0)));
        send(get("/api/profile")).andExpect(jsonPath("$.seen_tips", hasSize(0)));
    }

    @Test
    void rejectsATipThatDoesNotExist() throws Exception {
        send(put("/api/profile/seen-tips/unknown-tip")).andExpect(status().isBadRequest());

        send(get("/api/profile")).andExpect(jsonPath("$.seen_tips", hasSize(0)));
    }

    @Test
    void savingTheProfileDoesNotChangeSeenTips() throws Exception {
        send(put("/api/profile/seen-tips/plan-copy-day")).andExpect(status().isOk());

        send(put("/api/profile").content("{\"display_name\":\"Ola\",\"seen_tips\":[]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seen_tips", containsInAnyOrder("plan-copy-day")));
    }

    @Test
    void remembersWhenTheWeightLastChanged() throws Exception {
        send(post("/api/profile/health-consent"))
                .andExpect(jsonPath("$.weight_changed_at").value(nullValue()));
        String first = weightChangedAt(send(put("/api/profile").content("{\"weight\":80}")));
        String sameWeight = weightChangedAt(send(put("/api/profile").content("{\"weight\":80,\"age\":30}")));
        String newWeight = weightChangedAt(send(put("/api/profile").content("{\"weight\":79.5}")));

        assertThat(Instant.parse(sameWeight)).isCloseTo(Instant.parse(first), within(1, ChronoUnit.MILLIS));
        assertThat(Instant.parse(newWeight)).isAfter(Instant.parse(first));
    }

    @Test
    void forgetsTheWeightDateWhenHealthConsentIsWithdrawn() throws Exception {
        send(post("/api/profile/health-consent")).andExpect(status().isOk());
        send(put("/api/profile").content("{\"weight\":80}"))
                .andExpect(jsonPath("$.weight_changed_at").isNotEmpty());

        send(delete("/api/profile/health-consent"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.weight_changed_at").value(nullValue()));
    }

    private String weightChangedAt(ResultActions response) throws Exception {
        String body = response.andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.weight_changed_at");
    }

    private CompletableFuture<Void> seenInBackground(String tip) {
        return CompletableFuture.runAsync(() -> {
            try {
                send(put("/api/profile/seen-tips/" + tip)).andExpect(status().isOk());
            } catch (Exception exception) {
                throw new IllegalStateException(exception);
            }
        });
    }
}
