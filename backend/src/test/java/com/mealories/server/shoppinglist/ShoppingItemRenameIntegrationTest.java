package com.mealories.server.shoppinglist;

import com.jayway.jsonpath.JsonPath;
import com.mealories.server.TestcontainersConfiguration;
import com.mealories.server.auth.ClerkTokens;
import com.mealories.server.user.User;
import com.mealories.server.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.UUID;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ShoppingItemRenameIntegrationTest {

    private static final String LIST = "/api/shopping-list";
    private static final String DEPARTMENTS = LIST + "/departments";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    private String token;

    @BeforeEach
    void saveUser() {
        User user = new User();
        user.setEmail("user-" + UUID.randomUUID() + "@example.com");
        token = ClerkTokens.forUser(userRepository.save(user));
    }

    private ResultActions send(String method, String path, String body) throws Exception {
        return mockMvc.perform(request(HttpMethod.valueOf(method), path)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .header(HttpHeaders.ACCEPT_LANGUAGE, "en")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private String addItem(String name) throws Exception {
        String created = send("POST", LIST, "{\"ingredient_name\":\"" + name + "\",\"quantity\":2,\"unit\":\"l\"}")
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(created, "$.id");
    }

    private ResultActions patch(String id, String body) throws Exception {
        return send("PATCH", LIST + "/" + id, body);
    }

    private ResultActions rename(String id, String name) throws Exception {
        return patch(id, "{\"ingredient_name\":\"" + name + "\"}").andExpect(status().isOk());
    }

    private void renameKeepingDepartment(String id, String name) throws Exception {
        patch(id, "{\"ingredient_name\":\"" + name + "\",\"keep_department\":true}").andExpect(status().isOk());
    }

    private void assign(String name, String department) throws Exception {
        send("PUT", DEPARTMENTS + "/assignments",
                "{\"product_name\":\"" + name + "\",\"department\":\"" + department + "\"}").andExpect(status().isOk());
    }

    @Test
    void renamesAnItemAndKeepsItsFirstNameAndOtherDetails() throws Exception {
        String id = addItem("Milk");
        patch(id, "{\"is_checked\":true}").andExpect(status().isOk());

        rename(id, "Oat milk");
        rename(id, "Soy milk");

        send("GET", LIST, "")
                .andExpect(jsonPath("$[0].ingredient_name").value("Soy milk"))
                .andExpect(jsonPath("$[0].original_name").value("Milk"))
                .andExpect(jsonPath("$[0].quantity").value(2))
                .andExpect(jsonPath("$[0].unit").value("l"))
                .andExpect(jsonPath("$[0].is_checked").value(true));
    }

    @Test
    void checkingAnItemLeavesItsNameAlone() throws Exception {
        patch(addItem("Milk"), "{\"is_checked\":true}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.is_checked").value(true))
                .andExpect(jsonPath("$.ingredient_name").value("Milk"))
                .andExpect(jsonPath("$.original_name").value(nullValue()));
    }

    @ParameterizedTest
    @CsvSource({
            "'', 0, Enter the product name.",
            "' ', 1, Enter the product name.",
            "a, 256, The name can have at most 255 characters."
    })
    void rejectsABlankOrTooLongNameWithoutChangingTheItem(String text, int times, String message) throws Exception {
        String id = addItem("Milk");

        patch(id, "{\"is_checked\":true,\"ingredient_name\":\"" + text.repeat(times) + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(message));

        send("GET", LIST, "")
                .andExpect(jsonPath("$[0].ingredient_name").value("Milk"))
                .andExpect(jsonPath("$[0].is_checked").value(false));
    }

    @Test
    void remembersTheDepartmentOfTheOldNameForTheNewOne() throws Exception {
        String id = addItem("Hummus");
        assign("Hummus", "dairy");

        renameKeepingDepartment(id, " Classic  HUMMUS ");

        send("GET", DEPARTMENTS, "")
                .andExpect(jsonPath("$.assignments[*].product_name", contains("classic hummus", "hummus")))
                .andExpect(jsonPath("$.assignments[*].department", contains("dairy", "dairy")));
    }

    @Test
    void keepsTheDepartmentAlreadyRememberedForTheNewName() throws Exception {
        String id = addItem("Hummus");
        assign("Hummus", "dairy");
        assign("Bread", "bakery");

        renameKeepingDepartment(id, "Bread");

        send("GET", DEPARTMENTS, "")
                .andExpect(jsonPath("$.assignments[*].department", contains("bakery", "dairy")));
    }

    @Test
    void undoingARenameDoesNotRememberADepartmentForTheOldName() throws Exception {
        String id = addItem("Paper towels");
        assign("Kitchen roll", "dairy");
        renameKeepingDepartment(id, "Kitchen roll");

        rename(id, "Paper towels");

        send("GET", DEPARTMENTS, "")
                .andExpect(jsonPath("$.assignments[*].product_name", contains("kitchen roll")));
    }

    @Test
    void remembersNoDepartmentWhenTheOldNameHadNone() throws Exception {
        renameKeepingDepartment(addItem("Milk"), "Bread");

        send("GET", DEPARTMENTS, "").andExpect(jsonPath("$.assignments", empty()));
    }

    @Test
    void keepsTheFirstNameOfARestoredItemButRejectsATooLongOne() throws Exception {
        send("POST", LIST, "{\"ingredient_name\":\"Oat milk\",\"original_name\":\"Milk\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.original_name").value("Milk"));
        send("POST", LIST, "{\"ingredient_name\":\"Oat milk\",\"original_name\":\"" + "a".repeat(256) + "\"}")
                .andExpect(status().isBadRequest());
    }
}
