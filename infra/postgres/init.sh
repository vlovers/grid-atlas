#!/bin/sh
set -eu
psql -X -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set=db_name="$POSTGRES_DB" \
  --set=owner_pass="$(cat /run/grid-keys/owner)" \
  --set=reader_pass="$(cat /run/grid-keys/runtime)" \
  --set=backup_pass="$(cat /run/grid-keys/backup)" <<'SQL'
CREATE ROLE grid_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'owner_pass';
CREATE ROLE grid_reader LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'reader_pass';
CREATE ROLE grid_backup LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'backup_pass';
ALTER DATABASE :"db_name" OWNER TO grid_owner;
ALTER SCHEMA public OWNER TO grid_owner;
REVOKE ALL ON DATABASE :"db_name" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db_name" TO grid_owner,grid_reader,grid_backup;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO grid_reader,grid_backup;
GRANT pg_read_all_data TO grid_backup;
ALTER ROLE grid_reader SET default_transaction_read_only=on;
ALTER ROLE grid_reader SET statement_timeout='10s';
ALTER ROLE grid_reader SET idle_in_transaction_session_timeout='15s';
ALTER ROLE grid_backup SET default_transaction_read_only=on;
SQL
