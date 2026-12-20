CREATE TABLE user_meal_ingredients (
    id uuid NOT NULL,
    meal_id uuid NOT NULL,
    product_id uuid,
    name varchar(255) NOT NULL,
    amount double precision NOT NULL,
    unit varchar(255) NOT NULL,
    section varchar(255),
    included boolean NOT NULL,
    position integer NOT NULL,
    CONSTRAINT user_meal_ingredients_pkey PRIMARY KEY (id),
    CONSTRAINT user_meal_ingredients_meal_fkey FOREIGN KEY (meal_id) REFERENCES user_meals (id) ON DELETE CASCADE,
    CONSTRAINT user_meal_ingredients_product_fkey FOREIGN KEY (product_id) REFERENCES products (id)
);

CREATE INDEX user_meal_ingredients_meal_idx ON user_meal_ingredients (meal_id);
CREATE INDEX user_meal_ingredients_product_idx ON user_meal_ingredients (product_id);
