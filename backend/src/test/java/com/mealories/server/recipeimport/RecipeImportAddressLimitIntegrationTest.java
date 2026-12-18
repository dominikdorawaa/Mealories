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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "recipe-import.address-daily-limit=2")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class RecipeImportAddressLimitIntegrationTest {

    private static final String JOBS = "/api/recipe-imports/jobs";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RecipeImportAttemptRepository attempts;

    @Autowired
    private RecipeImportRepository imports;

    @MockitoBean
    private RecipeReader reader;

    @AfterEach
    void clear() {
        imports.deleteAll();
        attempts.deleteAll();
    }

    @Test
    void limitsImportsFromOneAddressAcrossAccounts() throws Exception {
        when(reader.read(any(), any())).thenReturn(List.of());

        mockMvc.perform(submit(saveUser(), "203.0.113.7")).andExpect(status().isAccepted());
        mockMvc.perform(submit(saveUser(), "203.0.113.7")).andExpect(status().isAccepted());

        mockMvc.perform(submit(saveUser(), "203.0.113.7"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error").value("Z tej sieci wykonano dziś za dużo importów. Spróbuj jutro."));
        mockMvc.perform(submit(saveUser(), "198.51.100.4")).andExpect(status().isAccepted());
    }

    @Test
    void usesTheConnectionAddressWithoutTheCloudflareHeader() throws Exception {
        when(reader.read(any(), any())).thenReturn(List.of());

        mockMvc.perform(submit(saveUser(), null).with(remoteAddress("192.0.2.10"))).andExpect(status().isAccepted());
        mockMvc.perform(submit(saveUser(), null).with(remoteAddress("192.0.2.10"))).andExpect(status().isAccepted());

        mockMvc.perform(submit(saveUser(), null).with(remoteAddress("192.0.2.10")))
                .andExpect(status().isTooManyRequests());
    }

    private static RequestPostProcessor remoteAddress(String address) {
        return request -> {
            request.setRemoteAddr(address);
            return request;
        };
    }

    private MockMultipartHttpServletRequestBuilder submit(User user, String address) {
        MockMultipartHttpServletRequestBuilder request = multipart(JOBS);
        request.param("text", "Omlet").header(HttpHeaders.AUTHORIZATION, "Bearer " + ClerkTokens.forUser(user));
        if (address != null) {
            request.header(RecipeImportJobController.CLOUDFLARE_ADDRESS, address);
        }
        return request;
    }

    private User saveUser() {
        User user = new User();
        user.setEmail("address-" + UUID.randomUUID() + "@example.com");
        user.setRole(UserRole.USER);
        return userRepository.save(user);
    }
}
