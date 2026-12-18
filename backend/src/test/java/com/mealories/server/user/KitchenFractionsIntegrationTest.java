package com.mealories.server.user;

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

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class KitchenFractionsIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    private String token;

    @BeforeEach
    void saveUser() {
        User user = new User();
        user.setEmail("fractions-" + UUID.randomUUID() + "@example.com");
        userRepository.save(user);
        token = ClerkTokens.forUser(user);
    }

    private ResultActions send(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON));
    }

    @Test
    void showsKitchenMeasuresAsFractionsByDefault() throws Exception {
        send(get("/api/profile"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kitchen_fractions").value(true));
    }

    @Test
    void remembersDecimalAmountsWithoutHealthConsent() throws Exception {
        send(put("/api/profile").content("{\"kitchen_fractions\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kitchen_fractions").value(false));

        send(put("/api/profile").content("{\"display_name\":\"Ola\"}"))
                .andExpect(status().isOk());

        send(get("/api/profile"))
                .andExpect(jsonPath("$.kitchen_fractions").value(false))
                .andExpect(jsonPath("$.display_name").value("Ola"));
    }

    @Test
    void keepsTheChoiceWhenHealthConsentIsWithdrawn() throws Exception {
        send(post("/api/profile/health-consent")).andExpect(status().isOk());
        send(put("/api/profile").content("{\"kitchen_fractions\":false}")).andExpect(status().isOk());

        send(delete("/api/profile/health-consent"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kitchen_fractions").value(false));
    }
}
