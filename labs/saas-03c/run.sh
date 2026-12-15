#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
# Ningún valor de conexión del entorno debe alcanzar una base preexistente.
for key in ${!PG@}; do unset "$key"; done
for bin in initdb pg_ctl psql; do command -v "$bin" >/dev/null; done
work=$(mktemp -d)
export PGHOST="$work" PGPORT=55439 PGDATABASE=postgres PGCONNECT_TIMEOUT=4
started=false
cleanup() {
  if "$started"; then pg_ctl -D "$work/data" -m immediate -w stop >/dev/null || return 1; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
options="-k '$work' -p $PGPORT -c listen_addresses='' -c unix_socket_permissions=0700"
auth=(-A trust)
if [[ ${1:-} == --loopback ]]; then
  umask 077
  export PGHOST=127.0.0.1
  options="-k '' -p $PGPORT -c listen_addresses='127.0.0.1'"
  export PGPASSFILE="$work/pass"
  for role in lab_owner ana bruno; do
    openssl rand -hex 24 > "$work/$role.key"
    printf '%s:%s:%s:%s:%s\n' "$PGHOST" "$PGPORT" "$PGDATABASE" "$role" "$(<"$work/$role.key")" >> "$PGPASSFILE"
  done
  auth=(--auth-local=reject --auth-host=scram-sha-256 --pwfile="$work/lab_owner.key")
fi
initdb -D "$work/data" -U lab_owner --no-locale "${auth[@]}" >/dev/null
pg_ctl -D "$work/data" -l "$work/postgres.log" -o "$options" -w start >/dev/null || { cat "$work/postgres.log" >&2; exit 1; }
started=true
sql() { psql -X -qAt -v ON_ERROR_STOP=1 -U "$1" -c "$2"; }
equal() { if [[ "$1" != "$2" ]]; then echo "Esperado: $2. Observado: $1" >&2; exit 1; fi; }
sql lab_owner 'SHOW server_version'
psql -Xq -v ON_ERROR_STOP=1 -U lab_owner -f ../../docs/backend/schema.sql -f fixture.sql
if [[ ${1:-} == --loopback ]]; then
  for role in ana bruno; do
    printf "ALTER ROLE %s PASSWORD '%s';\n" "$role" "$(<"$work/$role.key")"
  done | psql -Xq -v ON_ERROR_STOP=1 -U lab_owner
fi
for actor in ana bruno; do
  equal "$(sql "$actor" "SELECT NOT rolsuper AND NOT rolbypassrls AND row_security_active('calendar_items') FROM pg_roles WHERE rolname=current_user")" t
  equal "$(sql "$actor" 'SELECT handle FROM users')" "$actor"
done
op1=20000000-0000-4000-8000-000000000001
op2=20000000-0000-4000-8000-000000000002
op3=20000000-0000-4000-8000-000000000003
state="SELECT (SELECT count(*) FROM calendar_items),(SELECT count(*) FROM idempotency_records),(SELECT count(*) FROM sync_changes),(SELECT revision FROM sync_heads)"
equal "$(sql ana "BEGIN; SELECT lab_write('$op1','muestra'); ROLLBACK; $state")" $'1\n0|0|0|0'
equal "$(sql ana "SELECT lab_write('$op1','muestra')")" 1
equal "$(sql bruno "$state")" '0|0|0|0'
ana_calendar=$(sql ana 'SELECT id FROM calendars')
equal "$(sql bruno "WITH changed AS (UPDATE calendar_items SET content='{}' WHERE calendar_id='$ana_calendar' RETURNING id) SELECT count(*) FROM changed")" 0
sql bruno "DO \$\$ BEGIN BEGIN
  INSERT INTO calendar_items(calendar_id,client_id,time_zone,content,updated_by)
  VALUES ('$ana_calendar','prueba','UTC','{}',lab_actor());
  RAISE EXCEPTION 'Se esperaba denegación RLS';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END; END \$\$"
equal "$(sql bruno "SELECT lab_write('$op1','muestra')")" 1
sql ana "DO \$\$ DECLARE key_name text; BEGIN BEGIN
  PERFORM lab_write('$op1','segunda-fila');
  RAISE EXCEPTION 'Se esperaba recibo repetido';
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS key_name = CONSTRAINT_NAME;
    IF key_name <> 'idempotency_records_pkey' THEN RAISE; END IF;
  END; END \$\$"
equal "$(sql ana "$state")" '1|1|1|1'
echo 'OK aislamiento, escritura propia, rollback y unicidad del recibo por actor'

# Esperar confirmación del escritor, manteniendo abierta su transacción.
coproc WRITER { psql -XqAt -v ON_ERROR_STOP=1 -U ana; }
writer_pid=$WRITER_PID
printf "BEGIN; SELECT lab_write('%s','segunda');\n" "$op2" >&"${WRITER[1]}"
read -r -t 10 pending <&"${WRITER[0]}"
equal "$pending" 2
equal "$(sql ana "$state")" '1|1|1|1'
# Un segundo escritor sobre la misma cabeza observa la contención; reintenta tras commit.
sql ana "SET lock_timeout='200ms'; DO \$\$ BEGIN BEGIN
  PERFORM lab_write('$op3','tercera');
  RAISE EXCEPTION 'Se esperaba espera de bloqueo';
  EXCEPTION WHEN lock_not_available THEN NULL; END; END \$\$"
printf 'COMMIT;\n\\q\n' >&"${WRITER[1]}"
wait "$writer_pid"
equal "$(sql ana "SELECT lab_write('$op3','tercera')")" 3
equal "$(sql ana 'SELECT revision FROM sync_changes WHERE revision > 1 ORDER BY revision LIMIT 1')" 2
equal "$(sql ana 'SELECT revision FROM sync_changes WHERE revision > 2 ORDER BY revision LIMIT 1')" 3
equal "$(sql ana "$state")" '3|3|3|3'
equal "$(sql bruno "$state")" '1|1|1|1'
echo 'OK visibilidad antes/después del commit, contención y páginas por revisión'
