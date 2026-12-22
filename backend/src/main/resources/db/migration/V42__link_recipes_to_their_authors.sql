ALTER TABLE recipes
    ADD CONSTRAINT recipes_created_by_fkey FOREIGN KEY (created_by) REFERENCES app_users (id) NOT VALID;
