CREATE OR REPLACE FUNCTION products_search_vector_update() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  brand_name text;
  category_name text;
BEGIN
  SELECT name INTO brand_name FROM brands WHERE id = NEW.brand_id;
  SELECT name INTO category_name FROM categories WHERE id = NEW.category_id;
  NEW.search_vector :=
    setweight(to_tsvector('simple', immutable_unaccent(coalesce(NEW.title, ''))), 'A') ||
    setweight(to_tsvector('simple', immutable_unaccent(coalesce(brand_name, '') || ' ' || coalesce(category_name, ''))), 'B') ||
    setweight(to_tsvector('simple', immutable_unaccent(coalesce(NEW.description, ''))), 'C');
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER products_search_vector
BEFORE INSERT OR UPDATE OF title, description, brand_id, category_id ON products
FOR EACH ROW EXECUTE FUNCTION products_search_vector_update();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'table % is append-only', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER wallet_ledger_entries_immutable
BEFORE UPDATE OR DELETE ON wallet_ledger_entries
FOR EACH ROW EXECUTE FUNCTION reject_mutation();
--> statement-breakpoint
CREATE TRIGGER admin_audit_logs_immutable
BEFORE UPDATE OR DELETE ON admin_audit_logs
FOR EACH ROW EXECUTE FUNCTION reject_mutation();
--> statement-breakpoint
CREATE TRIGGER order_events_immutable
BEFORE UPDATE OR DELETE ON order_events
FOR EACH ROW EXECUTE FUNCTION reject_mutation();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION create_wallet_for_user() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO wallets (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER users_create_wallet
AFTER INSERT ON users
FOR EACH ROW EXECUTE FUNCTION create_wallet_for_user();
--> statement-breakpoint
ALTER TABLE users ADD CONSTRAINT users_avatar_media_id_fk FOREIGN KEY (avatar_media_id) REFERENCES media_objects(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE products ADD CONSTRAINT products_reserved_order_id_fk FOREIGN KEY (reserved_order_id) REFERENCES orders(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE product_images ADD CONSTRAINT product_images_product_position_unique UNIQUE (product_id, position) DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_user') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON wallet_ledger_entries, admin_audit_logs, order_events FROM app_user;
    REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM app_user;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
    REVOKE UPDATE, DELETE ON wallet_ledger_entries, admin_audit_logs, order_events FROM app_user;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_user;
  END IF;
END
$$;
