#!/bin/sh
set -eu
# Runs once inside the official postgres entrypoint with its bootstrap identity.
TASKFLOW_APP_PASSWORD=$(cat /run/secrets/app_db_password)
: "${TASKFLOW_APP_PASSWORD:?archivo de contraseña vacío}"
export TASKFLOW_APP_PASSWORD
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv app_password TASKFLOW_APP_PASSWORD
CREATE ROLE taskflow_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
REVOKE ALL ON DATABASE taskflow FROM PUBLIC;
GRANT CONNECT ON DATABASE taskflow TO taskflow_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO taskflow_app;
SQL
