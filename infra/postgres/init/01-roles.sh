#!/usr/bin/env bash
set -euo pipefail

: "${APP_DB_NAME:=marketplace}"
: "${MIGRATOR_PASSWORD:?MIGRATOR_PASSWORD is required}"
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is required}"
: "${UMAMI_DB_PASSWORD:=}"
: "${EXTRA_DATABASES:=}"

psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname postgres <<-SQL
  DO \$\$
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'migrator') THEN
      CREATE ROLE migrator LOGIN PASSWORD '${MIGRATOR_PASSWORD}';
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_user') THEN
      CREATE ROLE app_user LOGIN PASSWORD '${APP_DB_PASSWORD}';
    END IF;
  END
  \$\$;
SQL

create_app_database() {
  local database_name="$1"
  if ! psql --username "${POSTGRES_USER:-postgres}" --dbname postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '${database_name}'" | grep -q 1; then
    psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname postgres -c "CREATE DATABASE \"${database_name}\" OWNER migrator"
  fi
  psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname "${database_name}" <<-SQL
    ALTER DATABASE "${database_name}" SET timezone TO 'Asia/Jakarta';
    REVOKE ALL ON DATABASE "${database_name}" FROM PUBLIC;
    GRANT CONNECT, TEMPORARY ON DATABASE "${database_name}" TO app_user;
    REVOKE CREATE ON SCHEMA public FROM PUBLIC;
    GRANT USAGE ON SCHEMA public TO app_user;
    ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
    ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user;
    ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user;
    CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION app_user;
SQL
}

create_app_database "${APP_DB_NAME}"

for extra_database in ${EXTRA_DATABASES}; do
  create_app_database "${extra_database}"
done

if [ -n "${UMAMI_DB_PASSWORD}" ]; then
  psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname postgres <<-SQL
    DO \$\$
    BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'umami') THEN
        CREATE ROLE umami LOGIN PASSWORD '${UMAMI_DB_PASSWORD}';
      END IF;
    END
    \$\$;
SQL
  if ! psql --username "${POSTGRES_USER:-postgres}" --dbname postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'umami'" | grep -q 1; then
    psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname postgres -c "CREATE DATABASE umami OWNER umami"
  fi
fi
