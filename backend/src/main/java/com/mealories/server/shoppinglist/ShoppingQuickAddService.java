package com.mealories.server.shoppinglist;

import com.mealories.server.handler.InputChecks;
import com.mealories.server.user.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static com.mealories.server.shoppinglist.ShoppingDepartmentService.normalizeProductName;

@Service
public class ShoppingQuickAddService {

    static final int MAX_NAMES = 128;

    public record HistoryEntry(String name, int timesAdded) {
    }

    private final ShoppingListRepository shoppingListRepository;
    private final ShoppingHistoryRepository historyRepository;

    public ShoppingQuickAddService(ShoppingListRepository shoppingListRepository, ShoppingHistoryRepository historyRepository) {
        this.shoppingListRepository = shoppingListRepository;
        this.historyRepository = historyRepository;
    }

    @Transactional
    public List<ShoppingListItem> addNames(User user, List<String> names) {
        InputChecks.require(names != null && !names.isEmpty(), "shopping.item-name-missing");
        InputChecks.require(names.size() <= MAX_NAMES, "error.validation-failed");
        names.forEach(name -> InputChecks.requireName(name, "shopping.item-name-missing"));

        List<ShoppingListItem> items = new ArrayList<>(shoppingListRepository.findByUserOrderByIsCheckedAscIngredientNameAsc(user));
        return names.stream().map(name -> addName(user, name.strip(), items)).toList();
    }

    private ShoppingListItem addName(User user, String name, List<ShoppingListItem> items) {
        String key = normalizeProductName(name);
        historyRepository.remember(user.getId(), name, key);
        List<ShoppingListItem> sameName = items.stream()
                .filter(item -> normalizeProductName(item.getIngredientName()).equals(key))
                .toList();
        if (sameName.isEmpty()) {
            ShoppingListItem created = new ShoppingListItem();
            created.setUser(user);
            created.setIngredientName(name);
            items.add(shoppingListRepository.save(created));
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
        return historyRepository.findTop200ByUserIdOrderByTimesAddedDescLastAddedAtDescNameAsc(user.getId()).stream()
                .map(entry -> new HistoryEntry(entry.getName(), entry.getTimesAdded()))
                .toList();
    }

    @Transactional
    public void forget(User user, String name) {
        historyRepository.deleteByUserIdAndNameKey(user.getId(), normalizeProductName(name));
    }
}
