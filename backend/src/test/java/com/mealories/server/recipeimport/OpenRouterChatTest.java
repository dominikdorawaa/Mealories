package com.mealories.server.recipeimport;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OpenRouterChatTest {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private final AtomicReference<String> requestBody = new AtomicReference<>();
    private HttpServer server;

    private OpenRouterChat chat(String answer) {
        try {
            server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (IOException exception) {
            throw new IllegalStateException(exception);
        }
        server.createContext("/chat/completions", exchange -> {
            requestBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] bytes = answer.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(bytes);
            }
        });
        server.start();
        return new OpenRouterChat("http://127.0.0.1:" + server.getAddress().getPort(), "secret-key", "test/model",
                List.of(), Duration.ofSeconds(5), 1234);
    }

    @AfterEach
    void stopServer() {
        if (server != null) {
            server.stop(0);
        }
    }

    @Test
    void limitsTheLengthOfTheAnswer() {
        OpenRouterChat chat = chat("{\"choices\":[{\"finish_reason\":\"stop\",\"message\":{\"content\":\"done\"}}]}");

        String content = chat.complete("system", "user");

        assertThat(content).isEqualTo("done");
        assertThat(MAPPER.readTree(requestBody.get()).path("max_tokens").asInt()).isEqualTo(1234);
    }

    @Test
    void rejectsAnAnswerCutAtTheLengthLimit() {
        OpenRouterChat chat = chat("{\"choices\":[{\"finish_reason\":\"length\",\"message\":{\"content\":\"{\\\"rec\"}}]}");

        assertThatThrownBy(() -> chat.complete("system", "user"))
                .isInstanceOfSatisfying(RecipeReaderException.class,
                        exception -> assertThat(exception.reason()).isEqualTo(RecipeReaderException.Reason.TOO_LONG));
    }
}
