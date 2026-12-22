package com.mealories.server.auth;

import com.mealories.server.handler.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.io.IOException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class ClerkUsersTest {

    private static final String USER_URL = "https://api.clerk.test/v1/users/user_123";

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final ClerkUsers clerkUsers = new ClerkUsers("https://api.clerk.test", "example-secret", builder);

    @Test
    void deletesTheUserWithTheSecretKey() {
        server.expect(requestTo(USER_URL))
                .andExpect(method(HttpMethod.DELETE))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer example-secret"))
                .andRespond(withSuccess());

        clerkUsers.delete("user_123");

        server.verify();
    }

    @Test
    void acceptsAUserThatIsAlreadyGone() {
        server.expect(requestTo(USER_URL)).andRespond(withStatus(HttpStatus.NOT_FOUND));

        clerkUsers.delete("user_123");

        server.verify();
    }

    @Test
    void triesAgainWhenTheConnectionBreaks() {
        server.expect(requestTo(USER_URL)).andRespond(withException(new IOException("Read timed out")));
        server.expect(requestTo(USER_URL)).andRespond(withStatus(HttpStatus.NOT_FOUND));

        clerkUsers.delete("user_123");

        server.verify();
    }

    @ParameterizedTest
    @ValueSource(ints = {401, 500})
    void reportsAFailure(int status) {
        server.expect(ExpectedCount.manyTimes(), requestTo(USER_URL))
                .andRespond(withStatus(HttpStatusCode.valueOf(status)));

        assertThatThrownBy(() -> clerkUsers.delete("user_123"))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.BAD_GATEWAY);
                    assertThat(exception.getMessageKey()).isEqualTo("account.deletion-failed");
                });
    }

    @Test
    void isUnavailableWithoutTheSecretKey() {
        ClerkUsers unconfigured = new ClerkUsers("https://api.clerk.test", " ");

        assertThatThrownBy(() -> unconfigured.delete("user_123"))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
                    assertThat(exception.getMessageKey()).isEqualTo("account.deletion-unavailable");
                });
    }
}
