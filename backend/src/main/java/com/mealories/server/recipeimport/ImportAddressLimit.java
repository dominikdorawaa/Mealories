package com.mealories.server.recipeimport;

import com.mealories.server.handler.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;

@Component
public class ImportAddressLimit {

    static final String ADDRESS_LIMIT_REACHED = "recipe-import.address-limit-reached";

    private final int dailyLimit;
    private final Map<String, Integer> used = new HashMap<>();
    private LocalDate day;

    public ImportAddressLimit(@Value("${recipe-import.address-daily-limit:15}") int dailyLimit) {
        this.dailyLimit = dailyLimit;
    }

    public synchronized void use(String address) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        if (!today.equals(day)) {
            used.clear();
            day = today;
        }
        int count = used.getOrDefault(address, 0);
        if (count >= dailyLimit) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, ADDRESS_LIMIT_REACHED);
        }
        used.put(address, count + 1);
    }
}
