-- Conexiones del ensayo usan roles ordinarios; el dueño solo instala el fixture.
CREATE ROLE lab_personal NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE ana LOGIN IN ROLE lab_personal;
CREATE ROLE bruno LOGIN IN ROLE lab_personal;

INSERT INTO users (id,handle,display_name,time_zone) VALUES
 ('10000000-0000-4000-8000-000000000001','ana','Ana ficticia','UTC'),
 ('10000000-0000-4000-8000-000000000002','bruno','Bruno ficticio','UTC');
INSERT INTO calendars (owner_user_id,name,client_id,time_zone)
 SELECT id,'Personal','personal','UTC' FROM users;
INSERT INTO sync_heads (user_id) SELECT id FROM users;

CREATE POLICY own_user ON users FOR SELECT TO lab_personal USING (handle = current_user);
GRANT SELECT (id,handle) ON users TO lab_personal;
CREATE FUNCTION lab_actor() RETURNS uuid LANGUAGE sql STABLE SECURITY INVOKER AS
 'SELECT id FROM users WHERE handle = current_user';
GRANT SELECT ON calendars TO lab_personal;
CREATE POLICY own_calendar ON calendars FOR SELECT TO lab_personal USING (owner_user_id = lab_actor());

GRANT SELECT, INSERT, UPDATE ON calendar_items TO lab_personal;
CREATE POLICY own_item ON calendar_items TO lab_personal
 USING (EXISTS (SELECT 1 FROM calendars c WHERE c.id = calendar_id))
 WITH CHECK (updated_by = lab_actor() AND EXISTS (SELECT 1 FROM calendars c WHERE c.id = calendar_id));

GRANT SELECT, INSERT ON idempotency_records, sync_changes TO lab_personal;
GRANT SELECT, UPDATE (revision) ON sync_heads TO lab_personal;
CREATE POLICY own_receipt ON idempotency_records TO lab_personal
 USING (actor_id = lab_actor()) WITH CHECK (actor_id = lab_actor());
CREATE POLICY own_head ON sync_heads TO lab_personal
 USING (user_id = lab_actor()) WITH CHECK (user_id = lab_actor());
CREATE POLICY own_feed ON sync_changes TO lab_personal
 USING (user_id = lab_actor()) WITH CHECK (user_id = lab_actor());

CREATE FUNCTION lab_write(op uuid, local_id text) RETURNS bigint
LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE
  actor uuid := lab_actor();
  seq bigint;
  item uuid;
BEGIN
  UPDATE sync_heads SET revision = revision + 1 WHERE user_id = actor RETURNING revision INTO STRICT seq;
  INSERT INTO calendar_items (calendar_id,client_id,time_zone,content,updated_by)
    SELECT id, local_id, 'UTC', jsonb_build_object('text',local_id), actor FROM calendars
    RETURNING id INTO STRICT item;
  INSERT INTO idempotency_records VALUES (actor,op,local_id,jsonb_build_object('id',item),now()+interval '1 day');
  INSERT INTO sync_changes VALUES (actor,seq,'item',item,'upsert',jsonb_build_object('text',local_id),now());
  RETURN seq;
END $$;
