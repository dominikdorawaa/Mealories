package com.mealories.server.recipeimport;

import lombok.RequiredArgsConstructor;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/recipe-imports")
@RequiredArgsConstructor
public class RecipeImportController {

    private final RecipeImportService importService;
    private final RecipePhotoGrouper photoGrouper;

    @GetMapping("/quota")
    public ImportQuotaStatus quota(Authentication authentication) {
        return importService.quota(authentication.getName());
    }

    @PostMapping(path = "/photo-groups", consumes = "multipart/form-data")
    public RecipePhotoGroups groupPhotos(@RequestParam(name = "files", required = false) List<MultipartFile> files,
                                         Authentication authentication) {
        return photoGrouper.group(files, authentication.getName(), LocaleContextHolder.getLocale());
    }
}
