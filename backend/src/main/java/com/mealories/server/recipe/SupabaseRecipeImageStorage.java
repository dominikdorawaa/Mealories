package com.mealories.server.recipe;

import com.mealories.server.handler.ApiException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.URI;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.regex.Pattern;

@Slf4j
@Component
public class SupabaseRecipeImageStorage implements RecipeImageStorage {

    static final String UPLOAD_UNAVAILABLE = "recipe.image-upload-unavailable";
    static final String UPLOAD_FAILED = "recipe.image-upload-failed";

    private static final Pattern FILE_NAME = Pattern.compile("[A-Za-z0-9_-]+\\.[A-Za-z0-9]+");

    private static final int PAGE_SIZE = 1000;
    private static final ParameterizedTypeReference<List<StoredFile>> STORED_FILES = new ParameterizedTypeReference<>() {
    };

    private final String baseUrl;
    private final String serviceRoleKey;
    private final String bucket;
    private final RestClient restClient;

    @Autowired
    public SupabaseRecipeImageStorage(@Value("${supabase.url:}") String baseUrl,
                                      @Value("${supabase.service-role-key:}") String serviceRoleKey,
                                      @Value("${supabase.storage.recipe-images-bucket:recipe-images}") String bucket) {
        this(baseUrl, serviceRoleKey, bucket, RestClient.builder().requestFactory(requestFactory()));
    }

    SupabaseRecipeImageStorage(String baseUrl, String serviceRoleKey, String bucket, RestClient.Builder builder) {
        this.baseUrl = baseUrl == null ? "" : baseUrl.trim().replaceAll("/+$", "");
        this.serviceRoleKey = serviceRoleKey == null ? "" : serviceRoleKey.trim();
        this.bucket = bucket;
        this.restClient = builder.build();
    }

    @Override
    public String store(String path, byte[] content, String contentType) {
        if (baseUrl.isEmpty() || serviceRoleKey.isEmpty()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, UPLOAD_UNAVAILABLE);
        }
        try {
            restClient.post()
                    .uri(URI.create(baseUrl + "/storage/v1/object/" + bucket + "/" + path))
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + serviceRoleKey)
                    .header("apikey", serviceRoleKey)
                    .header("x-upsert", "false")
                    .header(HttpHeaders.CACHE_CONTROL, "max-age=31536000")
                    .contentType(MediaType.parseMediaType(contentType))
                    .body(content)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException exception) {
            log.warn("Recipe image upload to Supabase Storage failed: {}", exception.getMessage());
            throw new ApiException(HttpStatus.BAD_GATEWAY, UPLOAD_FAILED);
        }
        return publicUrlPrefix() + path;
    }

    @Override
    public void delete(String url, UUID ownerId) {
        String ownerFolder = publicUrlPrefix() + ownerId + "/";
        if (baseUrl.isEmpty() || serviceRoleKey.isEmpty() || ownerId == null || url == null
                || !url.startsWith(ownerFolder)
                || !FILE_NAME.matcher(url.substring(ownerFolder.length())).matches()) {
            return;
        }
        String path = url.substring(publicUrlPrefix().length());
        try {
            restClient.delete()
                    .uri(URI.create(baseUrl + "/storage/v1/object/" + bucket + "/" + path))
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + serviceRoleKey)
                    .header("apikey", serviceRoleKey)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException exception) {
            log.warn("Recipe image removal from Supabase Storage failed: {}", exception.getMessage());
        }
    }

    @Override
    public void deleteAll(UUID ownerId, Predicate<String> stillUsed) {
        if (baseUrl.isEmpty() || serviceRoleKey.isEmpty()) {
            return;
        }
        List<String> unused = listPaths(ownerId).stream()
                .filter(path -> !stillUsed.test(publicUrlPrefix() + path))
                .toList();
        for (int start = 0; start < unused.size(); start += PAGE_SIZE) {
            send(HttpMethod.DELETE, bucket, Map.of("prefixes", unused.subList(start, Math.min(start + PAGE_SIZE, unused.size()))))
                    .toBodilessEntity();
        }
    }

    private List<String> listPaths(UUID ownerId) {
        List<String> paths = new ArrayList<>();
        List<StoredFile> page;
        do {
            page = send(HttpMethod.POST, "list/" + bucket,
                    Map.of("prefix", ownerId.toString(), "limit", PAGE_SIZE, "offset", paths.size())).body(STORED_FILES);
            page.forEach(file -> paths.add(ownerId + "/" + file.name()));
        } while (page.size() == PAGE_SIZE);
        return paths;
    }

    private RestClient.ResponseSpec send(HttpMethod method, String path, Map<String, Object> body) {
        return restClient.method(method)
                .uri(URI.create(baseUrl + "/storage/v1/object/" + path))
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + serviceRoleKey)
                .header("apikey", serviceRoleKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve();
    }

    private record StoredFile(String name) {
    }

    private String publicUrlPrefix() {
        return baseUrl + "/storage/v1/object/public/" + bucket + "/";
    }

    private static SimpleClientHttpRequestFactory requestFactory() {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(20));
        return requestFactory;
    }
}
