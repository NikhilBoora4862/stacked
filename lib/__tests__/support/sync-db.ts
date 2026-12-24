import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";

/*
 * A real Postgres, in memory, set up like a Supabase project and then given
 * the real migration. For tests only.
 */

const MIGRATIONS = "supabase/migrations";

export const migrationSql = (): string =>
  readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"))
    .join("\n");

/**
 * What the migration relies on, as a hosted project has it: the API's roles,
 * a SQL editor role that isn't a superuser, and an auth schema it doesn't own.
 */
export const SUPABASE_PROJECT = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;
  create role supabase_auth_admin nologin noinherit;
  create role sql_editor nologin nosuperuser bypassrls;

  grant usage on schema public to anon, authenticated, service_role;
  grant usage, create on schema public to sql_editor;

  create schema auth authorization supabase_auth_admin;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create table auth.sessions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade
  );
  create table auth.audit_log_entries (
    id uuid primary key default gen_random_uuid(),
    payload json,
    created_at timestamptz default now(),
    ip_address varchar(64) not null default ''
  );
  alter table auth.users owner to supabase_auth_admin;
  alter table auth.sessions owner to supabase_auth_admin;
  alter table auth.audit_log_entries owner to supabase_auth_admin;
  alter table auth.users enable row level security;
  alter table auth.sessions enable row level security;
  alter table auth.audit_log_entries enable row level security;
  create function auth.uid() returns uuid language sql stable as $$
    select coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
    )::uuid
  $$;
  grant usage on schema auth to anon, authenticated, service_role, sql_editor;
  grant all on auth.users, auth.sessions, auth.audit_log_entries to sql_editor;
`;

/** "Grant API access to new tables automatically", for the switch turned on. */
export const EXPOSE_NEW_TABLES = `
  alter default privileges for role sql_editor in schema public
    grant all on tables to anon, authenticated, service_role;
  alter default privileges for role sql_editor in schema public
    grant all on sequences to anon, authenticated, service_role;
  alter default privileges for role sql_editor in schema public
    grant execute on functions to anon, authenticated, service_role;
`;

export interface SyncDb {
  pg: PGlite;
  /** Runs the migration as the SQL editor would. Returns its list of checks. */
  migrate(): Promise<{ check: string; result: string }[]>;
  /** Runs `work` the way the API would, for someone signed in, or signed out (null). */
  as<T>(userId: string | null, work: (tx: Transaction) => Promise<T>): Promise<T>;
  addUser(email?: string): Promise<string>;
}

export async function openSyncDb({ exposeNewTables = false, migrated = true } = {}): Promise<SyncDb> {
  const pg = new PGlite();
  await pg.exec(SUPABASE_PROJECT);
  if (exposeNewTables) await pg.exec(EXPOSE_NEW_TABLES);

  const db: SyncDb = {
    pg,
    async migrate() {
      await pg.exec("set role sql_editor");
      try {
        const results = await pg.exec(migrationSql());
        return results.at(-1)!.rows as { check: string; result: string }[];
      } finally {
        await pg.exec("reset role");
      }
    },
    as(userId, work) {
      return pg.transaction(async (tx) => {
        const role = userId ? "authenticated" : "anon";
        const claims = JSON.stringify(userId ? { sub: userId, role } : { role });
        await tx.query("select set_config('request.jwt.claims', $1, true)", [claims]);
        await tx.exec(`set local role ${role}`);
        return work(tx);
      });
    },
    async addUser(email = "someone@example.com") {
      const { rows } = await pg.query<{ id: string }>(
        "insert into auth.users (email) values ($1) returning id",
        [email],
      );
      await pg.query("insert into auth.sessions (user_id) values ($1)", [rows[0].id]);
      return rows[0].id;
    },
  };
  if (migrated) await db.migrate();
  return db;
}
