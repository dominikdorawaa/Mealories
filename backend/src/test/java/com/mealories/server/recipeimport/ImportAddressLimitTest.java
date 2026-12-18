package com.mealories.server.recipeimport;

import com.mealories.server.handler.ApiException;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ImportAddressLimitTest {

    private Instant now = Instant.parse("2026-12-17T23:59:00Z");

    private final Clock clock = new Clock() {
        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    };

    @Test
    void startsCountingAgainOnTheNextDay() {
        ImportAddressLimit limit = new ImportAddressLimit(1, clock);
        limit.use("203.0.113.7");
        assertThatThrownBy(() -> limit.use("203.0.113.7")).isInstanceOf(ApiException.class);

        now = Instant.parse("2026-12-18T00:01:00Z");

        assertThatCode(() -> limit.use("203.0.113.7")).doesNotThrowAnyException();
    }
}
