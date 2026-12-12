CREATE INDEX products_visible_name_idx ON products (name COLLATE polish_names, id) WHERE deleted_at IS NULL;
CREATE INDEX products_open_food_facts_duplicate_idx ON products (lower(name), lower(coalesce(brand, '')))
    WHERE source = 'OPEN_FOOD_FACTS' AND deleted_at IS NULL;
