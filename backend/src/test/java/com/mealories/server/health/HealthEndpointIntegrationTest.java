package com.mealories.server.health;

import com.mealories.server.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import javax.sql.DataSource;
import java.sql.SQLException;

import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class HealthEndpointIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoSpyBean
    private DataSource dataSource;

    @Test
    void healthIsAvailableWithoutAuthentication() throws Exception {
        mockMvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.components").doesNotExist());
    }

    @Test
    void healthIgnoresInvalidToken() throws Exception {
        mockMvc.perform(get("/health").header("Authorization", "Bearer invalid-token"))
                .andExpect(status().isOk());
    }

    @Test
    void healthIsDownWhenDatabaseIsUnreachable() throws Exception {
        doThrow(new SQLException("Connection refused")).when(dataSource).getConnection();

        mockMvc.perform(get("/health"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value("DOWN"));
    }

    @Test
    void otherActuatorPathsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/env"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/health/db"))
                .andExpect(status().isUnauthorized());
    }
}
