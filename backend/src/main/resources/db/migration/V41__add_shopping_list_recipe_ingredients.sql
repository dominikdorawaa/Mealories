CREATE TABLE shopping_list_recipe_ingredients (
    id uuid NOT NULL,
    list_recipe_id uuid NOT NULL,
    product_id uuid,
    name varchar(255) NOT NULL,
    amount double precision NOT NULL,
    unit varchar(255) NOT NULL,
    position integer NOT NULL,
    CONSTRAINT shopping_list_recipe_ingredients_pkey PRIMARY KEY (id),
    CONSTRAINT shopping_list_recipe_ingredients_recipe_fkey FOREIGN KEY (list_recipe_id) REFERENCES shopping_list_recipes (id) ON DELETE CASCADE,
    CONSTRAINT shopping_list_recipe_ingredients_product_fkey FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL
);

CREATE INDEX shopping_list_recipe_ingredients_recipe_idx ON shopping_list_recipe_ingredients (list_recipe_id);
CREATE INDEX shopping_list_recipe_ingredients_product_idx ON shopping_list_recipe_ingredients (product_id);
