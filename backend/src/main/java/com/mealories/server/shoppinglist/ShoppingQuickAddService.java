package com.mealories.server.shoppinglist;

import com.mealories.server.handler.ApiException;
import com.mealories.server.handler.InputChecks;
import com.mealories.server.user.User;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static com.mealories.server.shoppinglist.ShoppingDepartmentService.normalizeProductName;

@Service
public class ShoppingQuickAddService {

    static final int MAX_NEW_ITEMS = 128;

    public record NewItem(UUID id, String name) {
    }

    public record HistoryEntry(String name, int timesAdded) {
    }

    private final ShoppingListRepository shoppingListRepository;
    private final ShoppingHistoryRepository historyRepository;

    public ShoppingQuickAddService(ShoppingListRepository shoppingListRepository, ShoppingHistoryRepository historyRepository) {
        this.shoppingListRepository = shoppingListRepository;
        this.historyRepository = historyRepository;
    }

    @Transactional
    public List<ShoppingListItem> addItems(User user, List<NewItem> newItems) {
        InputChecks.require(newItems != null && !newItems.isEmpty(), "shopping.item-name-missing");
        InputChecks.require(newItems.size() <= MAX_NEW_ITEMS, "error.validation-failed");
        newItems.forEach(newItem -> {
            InputChecks.require(newItem != null && newItem.id() != null, "error.validation-failed");
            InputChecks.requireName(newItem.name(), "shopping.item-name-missing");
        });

        List<ShoppingListItem> items = new ArrayList<>(shoppingListRepository.findByUserOrderByIsCheckedAscIngredientNameAsc(user));
        return newItems.stream().map(newItem -> addItem(user, newItem.id(), newItem.name().strip(), items)).toList();
    }

    private ShoppingListItem addItem(User user, UUID id, String name, List<ShoppingListItem> items) {
        String key = normalizeProductName(name);
        historyRepository.remember(user.getId(), name, key, id);
        Optional<ShoppingListItem> alreadyAdded = items.stream().filter(item -> item.getId().equals(id)).findFirst();
        if (alreadyAdded.isPresent()) {
            return alreadyAdded.get();
        }
        List<ShoppingListItem> sameName = items.stream()
                .filter(item -> normalizeProductName(item.getIngredientName()).equals(key))
                .toList();
        if (sameName.isEmpty()) {
            shoppingListRepository.insertNew(id, user.getId(), name);
            ShoppingListItem created = shoppingListRepository.findByIdAndUser(id, user)
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "error.validation-failed"));
            items.add(created);
            return created;
        }
        ShoppingListItem reused = sameName.stream()
                .filter(item -> !Boolean.TRUE.equals(item.getIsChecked()))
                .findFirst()
                .orElseGet(sameName::getFirst);
        reused.setIsChecked(false);
        return reused;
    }

    @Transactional
    public void removeItems(User user, List<UUID> ids) {
        InputChecks.require(ids != null, "error.validation-failed");
        shoppingListRepository.deleteByUserAndIdIn(user, ids);
    }

    @Transactional(readOnly = true)
    public List<HistoryEntry> history(User user) {
        return historyRepository.findTop1000ByUserIdOrderByTimesAddedDescLastAddedAtDescNameAsc(user.getId()).stream()
                .map(entry -> new HistoryEntry(entry.getName(), entry.getTimesAdded()))
                .toList();
    }

    @Transactional
    public void stopSuggesting(User user, String name) {
        InputChecks.requireName(name, "shopping.item-name-missing");
        historyRepository.stopSuggesting(user.getId(), name.strip(), normalizeProductName(name));
    }
}
