package com.mealories.server.auth;

import com.mealories.server.handler.ApiException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;

@Slf4j
@Component
public class ClerkUsers {

    static final String DELETION_UNAVAILABLE = "account.deletion-unavailable";
    static final String DELETION_FAILED = "account.deletion-failed";
    private static final int ATTEMPTS = 2;

    private final String secretKey;
    private final RestClient restClient;

    @Autowired
    public ClerkUsers(@Value("${clerk.api-url}") String apiUrl, @Value("${clerk.secret-key:}") String secretKey) {
        this(apiUrl, secretKey, RestClient.builder().requestFactory(requestFactory()));
    }

    ClerkUsers(String apiUrl, String secretKey, RestClient.Builder builder) {
        this.secretKey = secretKey.trim();
        this.restClient = builder.baseUrl(apiUrl).build();
    }

    public void delete(String clerkUserId) {
        if (secretKey.isEmpty()) {
            log.error("Account deletion needs CLERK_SECRET_KEY");
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, DELETION_UNAVAILABLE);
        }
        for (int attempt = 1; attempt <= ATTEMPTS; attempt++) {
            if (tryDelete(clerkUserId)) {
                return;
            }
        }
        throw new ApiException(HttpStatus.BAD_GATEWAY, DELETION_FAILED);
    }

    private boolean tryDelete(String clerkUserId) {
        try {
            restClient.delete()
                    .uri("/v1/users/{id}", clerkUserId)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + secretKey)
                    .retrieve()
                    .toBodilessEntity();
            return true;
        } catch (HttpClientErrorException.NotFound exception) {
            return true;
        } catch (RestClientException exception) {
            log.warn("Deleting a Clerk user failed: {}", exception.getMessage());
            return false;
        }
    }

    private static SimpleClientHttpRequestFactory requestFactory() {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(3));
        requestFactory.setReadTimeout(Duration.ofSeconds(8));
        return requestFactory;
    }
}
