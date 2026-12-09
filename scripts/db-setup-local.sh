#!/usr/bin/env bash
# Creates local development and test databases with two roles:
#   cobuy_owner  owns the schema and runs migrations
#   cobuy_app    the runtime role: no ownership, no BYPASSRLS, so row-level security always applies
# Local only. Passwords here are development placeholders, never production credentials.
set -euo pipefail
PSQL=${PSQL:-"sudo -u postgres psql -v ON_ERROR_STOP=1"}
$PSQL <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cobuy_owner') THEN
    CREATE ROLE cobuy_owner LOGIN PASSWORD 'cobuy_owner_dev';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cobuy_app') THEN
    CREATE ROLE cobuy_app LOGIN PASSWORD 'cobuy_app_dev' NOBYPASSRLS;
  END IF;
END \$\$;
SQL
for db in cobuy_dev cobuy_test; do
  if ! $PSQL -tAc "SELECT 1 FROM pg_database WHERE datname='$db'" | grep -q 1; then
    $PSQL -c "CREATE DATABASE $db OWNER cobuy_owner"
  fi
  $PSQL -d "$db" -c "REVOKE ALL ON SCHEMA public FROM PUBLIC; GRANT USAGE ON SCHEMA public TO cobuy_app; ALTER SCHEMA public OWNER TO cobuy_owner;"
done
echo "Local databases ready: cobuy_dev, cobuy_test"
