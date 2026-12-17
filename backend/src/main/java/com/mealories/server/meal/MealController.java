package com.mealories.server.meal;

import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/meals")
@RequiredArgsConstructor
public class MealController {

    private final MealService mealService;

    @GetMapping
    public List<UserMeal> getMyMeals(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            Authentication authentication) {
        return mealService.findInRange(email(authentication), from, to);
    }

    @GetMapping("/recent")
    public List<RecentMeals.RecentMeal> getRecentMeals(Authentication authentication) {
        return mealService.findRecent(email(authentication));
    }

    @GetMapping("/{id}")
    public ResponseEntity<UserMeal> getMeal(@PathVariable UUID id, Authentication authentication) {
        return ResponseEntity.of(mealService.findOwn(id, email(authentication)));
    }

    @GetMapping("/day/{date}")
    public List<UserMeal> getMealsForDay(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            Authentication authentication) {
        return mealService.findForDay(email(authentication), date);
    }

    @PostMapping
    public UserMeal addMeal(@RequestBody UserMeal meal, Authentication authentication) {
        return mealService.add(meal, email(authentication));
    }

    @PutMapping("/{id}")
    public ResponseEntity<UserMeal> updateMeal(@PathVariable UUID id, @RequestBody UserMeal mealDetails,
            Authentication authentication) {
        return ResponseEntity.of(mealService.update(id, mealDetails, email(authentication)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteMeal(@PathVariable UUID id, Authentication authentication) {
        return mealService.delete(id, email(authentication))
                ? ResponseEntity.ok().build()
                : ResponseEntity.notFound().build();
    }

    private static String email(Authentication authentication) {
        return authentication == null ? null : authentication.getName();
    }
}
