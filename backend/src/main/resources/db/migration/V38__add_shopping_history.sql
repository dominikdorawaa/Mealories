CREATE TABLE shopping_history (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    name varchar(255) NOT NULL,
    name_key text NOT NULL,
    times_added integer NOT NULL,
    last_add_id uuid,
    last_added_at timestamp(6) with time zone NOT NULL DEFAULT now(),
    CONSTRAINT shopping_history_pkey PRIMARY KEY (id),
    CONSTRAINT shopping_history_user_fkey FOREIGN KEY (user_id) REFERENCES app_users (id) ON DELETE CASCADE,
    CONSTRAINT shopping_history_user_name_key UNIQUE (user_id, name_key)
);

INSERT INTO shopping_history (id, user_id, name, name_key, times_added, last_added_at)
SELECT gen_random_uuid(), user_id, min(btrim(ingredient_name)), name_key, count(*), coalesce(max(created_at), now())
FROM (
    SELECT user_id, ingredient_name, created_at, lower(btrim(regexp_replace(ingredient_name, '\s+', ' ', 'g'))) AS name_key
    FROM shopping_list
    WHERE quantity IS NULL AND recipe_id IS NULL
) typed
WHERE name_key <> ''
GROUP BY user_id, name_key;
