package com.mealories.server.shoppinglist;

import com.mealories.server.user.User;
import com.mealories.server.user.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/shopping-list")
public class ShoppingQuickAddController {

    public record AddItemsRequest(List<ShoppingQuickAddService.NewItem> items) {
    }

    public record RemovalRequest(List<UUID> ids) {
    }

    public record StopSuggestingRequest(String name) {
    }

    private final ShoppingQuickAddService quickAddService;
    private final UserRepository userRepository;

    public ShoppingQuickAddController(ShoppingQuickAddService quickAddService, UserRepository userRepository) {
        this.quickAddService = quickAddService;
        this.userRepository = userRepository;
    }

    private User user(Authentication authentication) {
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }

    @PostMapping("/items")
    public List<ShoppingListItem> addItems(@RequestBody AddItemsRequest request, Authentication authentication) {
        return quickAddService.addItems(user(authentication), request.items());
    }

    @PostMapping("/removals")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeItems(@RequestBody RemovalRequest request, Authentication authentication) {
        quickAddService.removeItems(user(authentication), request.ids());
    }

    @GetMapping("/history")
    public List<ShoppingQuickAddService.HistoryEntry> history(Authentication authentication) {
        return quickAddService.history(user(authentication));
    }

    @PostMapping("/history/hidden")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void stopSuggesting(@RequestBody StopSuggestingRequest request, Authentication authentication) {
        quickAddService.stopSuggesting(user(authentication), request.name());
    }
}
