package com.mealories.server.recipeimport;

import com.mealories.server.handler.ApiException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

@Component
public class ImportAddressLimit {

    static final String ADDRESS_LIMIT_REACHED = "recipe-import.address-limit-reached";

    private final int dailyLimit;
    private final Clock clock;
    private final Map<String, Integer> importsByAddress = new HashMap<>();
    private LocalDate day;

    @Autowired
    public ImportAddressLimit(@Value("${recipe-import.address-daily-limit:15}") int dailyLimit) {
        this(dailyLimit, Clock.systemUTC());
    }

    ImportAddressLimit(int dailyLimit, Clock clock) {
        this.dailyLimit = dailyLimit;
        this.clock = clock;
    }

    public synchronized void use(String address) {
        LocalDate today = LocalDate.now(clock);
        if (!today.equals(day)) {
            importsByAddress.clear();
            day = today;
        }
        int count = importsByAddress.getOrDefault(address, 0);
        if (count >= dailyLimit) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, ADDRESS_LIMIT_REACHED);
        }
        importsByAddress.put(address, count + 1);
    }
}
