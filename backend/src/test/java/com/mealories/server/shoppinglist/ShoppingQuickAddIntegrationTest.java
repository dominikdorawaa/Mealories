package com.mealories.server.shoppinglist;

import com.mealories.server.TestcontainersConfiguration;
import com.mealories.server.auth.ClerkTokens;
import com.mealories.server.user.User;
import com.mealories.server.user.UserRepository;
import com.mealories.server.user.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ShoppingQuickAddIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ShoppingListRepository shoppingListRepository;

    private User user;

    @BeforeEach
    void createUser() {
        user = saveUser();
    }

    private User saveUser() {
        User created = new User();
        created.setEmail("user-" + UUID.randomUUID() + "@example.com");
        created.setRole(UserRole.USER);
        return userRepository.save(created);
    }

    private ShoppingListItem saveItem(User owner, String name, Double quantity, boolean checked) {
        ShoppingListItem item = new ShoppingListItem();
        item.setUser(owner);
        item.setIngredientName(name);
        item.setQuantity(quantity);
        item.setIsChecked(checked);
        return shoppingListRepository.save(item);
    }

    private ResultActions send(User sender, MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + ClerkTokens.forUser(sender))
                .contentType(MediaType.APPLICATION_JSON));
    }

    private ResultActions send(String items) throws Exception {
        return send(user, post("/api/shopping-list/items").content("{\"items\":" + items + "}"));
    }

    private String newItem(UUID id, String name) {
        return "{\"id\":\"%s\",\"name\":\"%s\"}".formatted(id, name);
    }

    private ResultActions add(String... names) throws Exception {
        return send(Stream.of(names).map(name -> newItem(UUID.randomUUID(), name)).collect(Collectors.joining(",", "[", "]")));
    }

    private ResultActions items(User owner) throws Exception {
        return send(owner, get("/api/shopping-list")).andExpect(status().isOk());
    }

    private ResultActions history(User owner) throws Exception {
        return send(owner, get("/api/shopping-list/history")).andExpect(status().isOk());
    }

    @Test
    void addsSeveralNamesAtOnceInTheOrderTheyWereGiven() throws Exception {
        add(" Milk ", "Bread")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].ingredient_name", contains("Milk", "Bread")))
                .andExpect(jsonPath("$[0].is_checked").value(false));

        items(user).andExpect(jsonPath("$[*].ingredient_name", contains("Bread", "Milk")));
    }

    @Test
    void reusesAnItemThatIsAlreadyOnTheList() throws Exception {
        ShoppingListItem rice = saveItem(user, "Brown  rice", 200.0, false);

        add("brown RICE", "Brown rice")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id", contains(rice.getId().toString(), rice.getId().toString())))
                .andExpect(jsonPath("$[0].quantity").value(200.0));

        items(user).andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void bringsABoughtItemBackOnlyWhenNoneIsLeftToBuy() throws Exception {
        saveItem(user, "Milk", null, true);
        ShoppingListItem toBuy = saveItem(user, "Milk", null, false);
        ShoppingListItem bread = saveItem(user, "Bread", null, true);

        add("Milk", "Bread")
                .andExpect(jsonPath("$[*].id", contains(toBuy.getId().toString(), bread.getId().toString())))
                .andExpect(jsonPath("$[1].is_checked").value(false));

        items(user).andExpect(jsonPath("$[*].is_checked", contains(false, false, true)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"null", "[]", "[null]", "[{\"name\":\"Milk\"}]",
            "[{\"id\":\"0b0c3c58-8c5b-4d0c-9f0e-2a5a3c1f7a11\",\"name\":\" \"}]"})
    void rejectsIncompleteItemsWithoutAddingAnything(String items) throws Exception {
        send(items).andExpect(status().isBadRequest());

        items(user).andExpect(jsonPath("$", empty()));
        history(user).andExpect(jsonPath("$", empty()));
    }

    @Test
    void rejectsTooLongNamesAndTooManyOfThem() throws Exception {
        add("a".repeat(256)).andExpect(status().isBadRequest());
        add(IntStream.rangeClosed(1, 129).mapToObj(number -> "Item " + number).toArray(String[]::new)).andExpect(status().isBadRequest());

        items(user).andExpect(jsonPath("$", empty()));
    }

    @Test
    void remembersTypedNamesWithTheMostOftenAddedFirst() throws Exception {
        add("Bread", "milk");
        add("Milk");
        send(user, post("/api/shopping-list").content("{\"ingredient_name\":\"Flour\",\"quantity\":100,\"unit\":\"g\"}"))
                .andExpect(status().isOk());
        send(user, delete("/api/shopping-list/clear")).andExpect(status().isOk());

        history(user)
                .andExpect(jsonPath("$[*].name", contains("Milk", "Bread")))
                .andExpect(jsonPath("$[*].times_added", contains(2, 1)));
        history(saveUser()).andExpect(jsonPath("$", empty()));
    }

    @Test
    void countsARepeatedRequestOnceAndKeepsTheItemId() throws Exception {
        UUID id = UUID.randomUUID();
        String request = "[" + newItem(id, "Milk") + "]";

        send(request).andExpect(jsonPath("$[0].id").value(id.toString()));
        send(request).andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(id.toString()));

        items(user).andExpect(jsonPath("$", hasSize(1)));
        history(user).andExpect(jsonPath("$[0].times_added").value(1));
    }

    @Test
    void doesNotTouchAnItemOfAnotherUserWithTheSameId() throws Exception {
        User stranger = saveUser();
        ShoppingListItem foreign = saveItem(stranger, "Tea", null, false);

        send("[" + newItem(foreign.getId(), "Milk") + "]").andExpect(status().isBadRequest());

        items(stranger).andExpect(jsonPath("$[0].ingredient_name").value("Tea"));
        items(user).andExpect(jsonPath("$", empty()));
        history(user).andExpect(jsonPath("$", empty()));
    }

    @Test
    void marksANameAsNotSuggestedUntilItIsAddedAgain() throws Exception {
        add("Milk");
        add("Milk");

        stopSuggesting(saveUser(), "Milk");
        history(user).andExpect(jsonPath("$[0].times_added").value(2));
        stopSuggesting(user, " MILK ");
        stopSuggesting(user, "Muesli");
        history(user).andExpect(jsonPath("$[*].name", contains("Muesli", "Milk")))
                .andExpect(jsonPath("$[*].times_added", contains(0, 0)));

        add("Milk");
        history(user).andExpect(jsonPath("$[0].name").value("Milk")).andExpect(jsonPath("$[0].times_added").value(1));
    }

    private void stopSuggesting(User owner, String name) throws Exception {
        send(owner, post("/api/shopping-list/history/hidden").content("{\"name\":\"" + name + "\"}")).andExpect(status().isNoContent());
    }

    @Test
    void removesOnlyTheChosenItemsOfTheirOwner() throws Exception {
        ShoppingListItem milk = saveItem(user, "Milk", null, true);
        ShoppingListItem bread = saveItem(user, "Bread", null, true);
        saveItem(user, "Rice", null, true);
        User stranger = saveUser();
        ShoppingListItem foreign = saveItem(stranger, "Tea", null, true);

        send(user, post("/api/shopping-list/removals")
                .content("{\"ids\":[\"%s\",\"%s\",\"%s\"]}".formatted(milk.getId(), bread.getId(), foreign.getId())))
                .andExpect(status().isNoContent());

        items(user).andExpect(jsonPath("$[*].ingredient_name", contains("Rice")));
        items(stranger).andExpect(jsonPath("$", hasSize(1)));
        send(user, post("/api/shopping-list/removals").content("{}")).andExpect(status().isBadRequest());
    }

    @Test
    void requiresSigningIn() throws Exception {
        mockMvc.perform(get("/api/shopping-list/history")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/shopping-list/items").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
    }
}
