package com.mealories.server.recipeimport;

import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/recipe-imports")
@RequiredArgsConstructor
public class RecipeImportController {

    private final RecipeImportService importService;

    @GetMapping("/quota")
    public ImportQuotaStatus quota(Authentication authentication) {
        return importService.quota(authentication.getName());
    }
}
