#!/usr/bin/env bash
# Backup and restore drill (Phase 6). Takes a logical backup of a database, restores it into a
# scratch database, and proves the copy is complete and still locked down:
#   1. every table's row count and content checksum match the source;
#   2. every migration is recorded;
#   3. row-level security is still on for every table, and the app role's grants are unchanged;
#   4. as the app role with no signed-in user, group data reads as empty.
# The scratch database is dropped at the end. Usage: scripts/backup-restore-drill.sh [source_db]
# Local only: uses `sudo -u postgres` (override with PSQL / PG_DUMP / PG_RESTORE).
set -euo pipefail
SRC=${1:-cobuy_dev}
DRILL=cobuy_restore_drill
PSQL=${PSQL:-"sudo -u postgres psql -v ON_ERROR_STOP=1 -X"}
PG_DUMP=${PG_DUMP:-"sudo -u postgres pg_dump"}
PG_RESTORE=${PG_RESTORE:-"sudo -u postgres pg_restore"}
DUMP=$(mktemp -d)/backup.dump
chmod 777 "$(dirname "$DUMP")"

t0=$(date +%s.%N)
$PG_DUMP --format=custom --file="$DUMP" "$SRC"
t1=$(date +%s.%N)
$PSQL -q -c "DROP DATABASE IF EXISTS $DRILL" -c "CREATE DATABASE $DRILL OWNER cobuy_owner"
$PG_RESTORE --exit-on-error --dbname="$DRILL" "$DUMP"
t2=$(date +%s.%N)

# Row counts and checksums for every table in public.
fingerprint() {
  $PSQL -d "$1" -tA <<'SQL'
DO $$ BEGIN PERFORM 1; END $$;
SELECT string_agg(format('%s:%s', t.relname, (xpath('/row/c/text()',
         query_to_xml(format('SELECT count(*) AS c FROM %I', t.relname), false, true, '')))[1]::text
       || ':' || (xpath('/row/m/text()',
         query_to_xml(format('SELECT coalesce(md5(string_agg(x::text, %L ORDER BY x::text)), %L) AS m FROM %I x', '|', 'empty', t.relname), false, true, '')))[1]::text), E'\n' ORDER BY t.relname)
FROM pg_class t JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname = 'public' AND t.relkind = 'r';
SQL
}
SRC_FP=$(fingerprint "$SRC")
DRILL_FP=$(fingerprint "$DRILL")
if [ "$SRC_FP" != "$DRILL_FP" ]; then
  echo "FAIL: restored data differs"; diff <(echo "$SRC_FP") <(echo "$DRILL_FP") || true; exit 1
fi
TABLES=$(echo "$SRC_FP" | wc -l)
ROWS=$(echo "$SRC_FP" | awk -F: '{s+=$2} END {print s}')

NO_RLS=$($PSQL -d "$DRILL" -tAc "SELECT string_agg(relname, ',') FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity AND relname <> 'schema_migrations'")
[ -z "$NO_RLS" ] || { echo "FAIL: RLS off after restore: $NO_RLS"; exit 1; }
GRANTS_SQL="SELECT string_agg(table_name || ':' || privilege_type, ',' ORDER BY table_name, privilege_type) FROM information_schema.role_table_grants WHERE grantee = 'cobuy_app'"
[ "$($PSQL -d "$SRC" -tAc "$GRANTS_SQL")" = "$($PSQL -d "$DRILL" -tAc "$GRANTS_SQL")" ] || { echo "FAIL: app role grants differ after restore"; exit 1; }
MIGRATIONS=$($PSQL -d "$DRILL" -tAc "SELECT count(*) FROM schema_migrations")
FILES=$(ls db/migrations/*.sql | wc -l)
[ "$MIGRATIONS" = "$FILES" ] || { echo "FAIL: $MIGRATIONS migrations recorded, $FILES files"; exit 1; }
VISIBLE=$($PSQL -d "$DRILL" -tAq -c "SET ROLE cobuy_app" -c "SELECT (SELECT count(*) FROM groups) + (SELECT count(*) FROM ledger_entries) + (SELECT count(*) FROM member_profiles)")
[ "$VISIBLE" = "0" ] || { echo "FAIL: app role sees $VISIBLE rows with no user"; exit 1; }

$PSQL -q -c "DROP DATABASE $DRILL"
SIZE=$(du -h "$DUMP" | cut -f1)
rm -rf "$(dirname "$DUMP")"
printf 'PASS: %s -> %s: %s tables, %s rows, dump %s, backup %.1fs, restore %.1fs; checksums match, RLS on, %s migrations, app role sees nothing without a user\n' \
  "$SRC" "$DRILL" "$TABLES" "$ROWS" "$SIZE" "$(echo "$t1 - $t0" | bc)" "$(echo "$t2 - $t1" | bc)" "$MIGRATIONS"
