"""Drop and recreate astro_db (terminates other sessions first)."""
import psycopg

MAINT_URL = "postgresql://postgres:postgres@localhost:5432/postgres"
DB_NAME = "astro_db"


def main() -> None:
    with psycopg.connect(MAINT_URL, autocommit=True) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT pg_terminate_backend(pid)
                FROM pg_stat_activity
                WHERE datname = %s AND pid <> pg_backend_pid()
                """,
                (DB_NAME,),
            )
            cur.execute(f"DROP DATABASE IF EXISTS {DB_NAME}")
            cur.execute(f"CREATE DATABASE {DB_NAME}")
    print(f"Database {DB_NAME} dropped and recreated.")


if __name__ == "__main__":
    main()
