import type { Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrationSql, openSyncDb, type SyncDb } from "./support/sync-db";

/*
 * The migration, on a real Postgres. What matters most: nobody can reach
 * another person's rows, and signed-out visitors can't reach anything.
 */

const KEY_1 = "aaaaaaaa-0000-4000-8000-000000000001";
const KEY_2 = "aaaaaaaa-0000-4000-8000-000000000002";
const RECORD = "bbbbbbbb-0000-4000-8000-000000000001";
const SALT = `${"A".repeat(22)}==`;
const IV = "A".repeat(16);
const WRAPPED = "A".repeat(64);

const addKeys = (tx: Transaction, userId: string, keyId = KEY_1) =>
  tx.query(
    `insert into public.sync_keys values ($1, $2, 1, $3, 600000, $4, $5, $3, $4, $5)`,
    [userId, keyId, SALT, IV, WRAPPED],
  );

/** The same upsert the API makes. */
const put = (
  tx: Transaction,
  userId: string,
  { id = RECORD, keyId = KEY_1, type = "plan", at = 1000, deleted = false, iv = IV, data = "QUJD" } = {},
) =>
  tx.query(
    `insert into public.sync_records (user_id, id, key_id, type, updated_at, deleted, iv, data)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     on conflict (user_id, id) do update set
       user_id = excluded.user_id, id = excluded.id, key_id = excluded.key_id, type = excluded.type,
       updated_at = excluded.updated_at, deleted = excluded.deleted, iv = excluded.iv, data = excluded.data`,
    [userId, id, keyId, type, at, deleted, iv, data],
  );

type Row = Record<string, unknown>;
const all = async (tx: Transaction, table: string) =>
  (await tx.query<Row>(`select * from public.${table}`)).rows;

describe("the migration", () => {
  for (const exposeNewTables of [false, true]) {
    describe(`in a project that ${exposeNewTables ? "grants" : "doesn't grant"} new tables to the API by itself`, () => {
      let db: SyncDb;
      beforeAll(async () => {
        db = await openSyncDb({ exposeNewTables, migrated: false });
      });
      afterAll(() => db.pg.close());

      it("passes its own checks, and again the second time", async () => {
        for (let run = 0; run < 2; run++) {
          const checks = await db.migrate();
          expect(checks).toHaveLength(6);
          expect(checks.filter((c) => c.result !== "ok")).toEqual([]);
        }
      });

      it("keeps what's stored when it's run again", async () => {
        const user = await db.addUser();
        await db.as(user, async (tx) => {
          await addKeys(tx, user);
          await put(tx, user);
        });
        const before = (await db.pg.query("select * from public.sync_records")).rows;
        await db.migrate();
        expect((await db.pg.query("select * from public.sync_records")).rows).toEqual(before);
        expect((await db.pg.query("select * from public.sync_keys")).rows).toHaveLength(1);
      });

      it("gives signed-out visitors nothing at all", async () => {
        const { rows } = await db.pg.query<{ what: string; ok: boolean }>(`
          select t || ' ' || p as what, has_table_privilege('anon', 'public.' || t, p) as ok
          from unnest(array['sync_keys', 'sync_records']) t,
               unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) p
          union all
          select 'sequence ' || p, has_sequence_privilege('anon', 'public.sync_records_seq', p)
          from unnest(array['usage', 'select', 'update']) p
          union all
          select proname, has_function_privilege('anon', oid, 'execute')
          from pg_proc where pronamespace = 'public'::regnamespace`);
        expect(rows).toHaveLength(14 + 3 + 3);
        expect(rows.filter((r) => r.ok)).toEqual([]);
      });

      it("gives signed-in people exactly what sync needs", async () => {
        const { rows } = await db.pg.query<{ what: string }>(`
          select t || ' ' || p as what
          from unnest(array['sync_keys', 'sync_records']) t,
               unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) p
          where has_table_privilege('authenticated', 'public.' || t, p)
          union all
          select proname || '()' from pg_proc
          where pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', oid, 'execute')
          union all
          select 'sync_keys update ' || attname from pg_attribute
          where attrelid = 'public.sync_keys'::regclass and attnum > 0
            and has_column_privilege('authenticated', attrelid, attnum, 'update')`);
        expect(rows.map((r) => r.what).sort()).toEqual(
          [
            "sync_keys select",
            "sync_keys insert",
            "sync_keys delete",
            "sync_records select",
            "sync_records insert",
            "sync_records update",
            "delete_my_account()",
            "sync_keys update passphrase_salt",
            "sync_keys update passphrase_iterations",
            "sync_keys update passphrase_iv",
            "sync_keys update passphrase_wrapped_key",
            "sync_keys update recovery_salt",
            "sync_keys update recovery_iv",
            "sync_keys update recovery_wrapped_key",
          ].sort(),
        );
      });
    });
  }

  it("says PROBLEM when something is off", async () => {
    const db = await openSyncDb({ migrated: true });
    // The list alone, without the statements before it that would put it right.
    const checks = migrationSql().slice(migrationSql().indexOf("select\n  checks.name"));
    await db.pg.exec(`
      alter table public.sync_records disable row level security;
      grant select on public.sync_keys to anon;
      revoke insert on public.sync_keys from authenticated;
      grant execute on function public.delete_my_account() to anon;
      revoke delete on auth.users, auth.audit_log_entries from sql_editor;
    `);
    const { rows } = await db.pg.query<{ result: string }>(checks);
    expect(rows.map((r) => r.result)).toEqual(Array(6).fill("PROBLEM"));
    // And running the whole file again puts back everything it's in charge of.
    await db.pg.exec("grant delete on auth.users, auth.audit_log_entries to sql_editor");
    expect((await db.migrate()).filter((c) => c.result !== "ok")).toEqual([]);
    await db.pg.close();
  });

  it("has one rule per table, for signed-in people only", async () => {
    const db = await openSyncDb();
    const { rows } = await db.pg.query(
      "select tablename, roles::text[] as roles, cmd, qual, with_check from pg_policies where schemaname = 'public' order by tablename",
    );
    const own = "(( SELECT auth.uid() AS uid) = user_id)";
    expect(rows).toEqual(
      ["sync_keys", "sync_records"].map((tablename) => ({
        tablename,
        roles: ["authenticated"],
        cmd: "ALL",
        qual: own,
        with_check: own,
      })),
    );
    await db.pg.close();
  });

  it("pins every function's search_path", async () => {
    const db = await openSyncDb();
    const { rows } = await db.pg.query<{ proname: string; prosecdef: boolean; proconfig: string[] }>(
      "select proname, prosecdef, proconfig from pg_proc where pronamespace = 'public'::regnamespace order by proname",
    );
    expect(rows.map((r) => r.proname)).toEqual([
      "delete_my_account",
      "sync_records_limit",
      "sync_records_stamp",
    ]);
    for (const r of rows) expect(r.proconfig, r.proname).toContain('search_path=""');
    // Only the one that has to.
    expect(rows.filter((r) => r.prosecdef).map((r) => r.proname)).toEqual(["delete_my_account"]);
    await db.pg.close();
  });
});

describe("people's rows", () => {
  let db: SyncDb;
  let a: string;
  let b: string;
  beforeAll(async () => {
    db = await openSyncDb();
    a = await db.addUser("a@example.com");
    b = await db.addUser("b@example.com");
    for (const user of [a, b]) {
      await db.as(user, async (tx) => {
        await addKeys(tx, user);
        await put(tx, user, { data: user === a ? "QUFB" : "QkJC" });
      });
    }
  });
  afterAll(() => db.pg.close());

  const everythingOfB = async () => [
    (await db.pg.query("select * from public.sync_keys where user_id = $1", [b])).rows,
    (await db.pg.query("select * from public.sync_records where user_id = $1", [b])).rows,
    (await db.pg.query("select * from auth.users where id = $1", [b])).rows,
  ];

  it("A sees only A's, even when asking for B's", async () => {
    await db.as(a, async (tx) => {
      for (const table of ["sync_keys", "sync_records"]) {
        expect((await all(tx, table)).map((r) => r.user_id)).toEqual([a]);
        const asked = await tx.query(`select * from public.${table} where user_id = $1`, [b]);
        expect(asked.rows).toEqual([]);
        const counted = await tx.query<{ n: number }>(`select count(*)::int n from public.${table}`);
        expect(counted.rows[0].n).toBe(1);
      }
    });
  });

  it("A can't add, change, take over or delete B's", async () => {
    const before = await everythingOfB();
    const refused: [string, (tx: Transaction) => Promise<unknown>][] = [
      ["add a record as B", (tx) => put(tx, b, { id: "bbbbbbbb-0000-4000-8000-00000000000f" })],
      ["replace B's record", (tx) => put(tx, b, { at: 9_999_999 })],
      ["add keys as B", (tx) => addKeys(tx, b, KEY_2)],
      ["hand A's record to B", (tx) => tx.query("update public.sync_records set user_id = $1, updated_at = 9999", [b])],
      ["hand A's keys to B", (tx) => tx.query("update public.sync_keys set user_id = $1", [b])],
      ["delete records", (tx) => tx.query("delete from public.sync_records")],
      ["empty a table", (tx) => tx.query("truncate public.sync_records")],
      ["read who has an account", (tx) => tx.query("select * from auth.users")],
      ["delete B's sign-in", (tx) => tx.query("delete from auth.users where id = $1", [b])],
    ];
    for (const [what, attempt] of refused) {
      await expect(db.as(a, attempt), what).rejects.toThrow(
        /permission denied|violates row-level security/,
      );
    }
    // These aren't refused: they just can't find B's rows.
    await db.as(a, async (tx) => {
      const changed = await tx.query(
        "update public.sync_records set data = 'QQ==', updated_at = 9999999 where user_id = $1",
        [b],
      );
      expect(changed.affectedRows).toBe(0);
      const rekeyed = await tx.query("update public.sync_keys set passphrase_iv = $1 where user_id = $2", [IV, b]);
      expect(rekeyed.affectedRows).toBe(0);
      const deleted = await tx.query("delete from public.sync_keys where user_id = $1", [b]);
      expect(deleted.affectedRows).toBe(0);
    });
    expect(await everythingOfB()).toEqual(before);
  });

  it("someone signed out can't do any of it", async () => {
    const before = await everythingOfB();
    const attempts: ((tx: Transaction) => Promise<unknown>)[] = [
      (tx) => all(tx, "sync_keys"),
      (tx) => all(tx, "sync_records"),
      (tx) => put(tx, b),
      (tx) => addKeys(tx, b, KEY_2),
      (tx) => tx.query("update public.sync_records set data = 'QQ=='"),
      (tx) => tx.query("delete from public.sync_keys"),
      (tx) => tx.query("select nextval('public.sync_records_seq')"),
      (tx) => tx.query("select public.delete_my_account()"),
    ];
    for (const attempt of attempts) {
      await expect(db.as(null, attempt)).rejects.toThrow(/permission denied/);
    }
    expect(await everythingOfB()).toEqual(before);
  });

  it("a sign-in with no user id sees nothing and can't write or delete", async () => {
    const nobody = <T>(work: (tx: Transaction) => Promise<T>) =>
      db.pg.transaction(async (tx) => {
        await tx.exec("set local role authenticated");
        return work(tx);
      });
    expect(await nobody((tx) => all(tx, "sync_records"))).toEqual([]);
    await expect(nobody((tx) => put(tx, b))).rejects.toThrow(/row-level security/);
    await expect(nobody((tx) => tx.query("select public.delete_my_account()"))).rejects.toThrow(/Not signed in/);
  });

  it("two people can have the same record id without meeting", async () => {
    const { rows } = await db.pg.query("select user_id, id from public.sync_records where id = $1", [RECORD]);
    expect(rows).toHaveLength(2);
  });
});

describe("last write wins", () => {
  let db: SyncDb;
  let user: string;
  beforeAll(async () => {
    db = await openSyncDb();
    user = await db.addUser();
    await db.as(user, (tx) => addKeys(tx, user));
  });
  afterAll(() => db.pg.close());

  const record = async () =>
    (await db.pg.query<Row>("select * from public.sync_records where user_id = $1 and id = $2", [user, RECORD]))
      .rows[0];

  it("takes a newer edit and ignores an older one or a repeat", async () => {
    await db.as(user, (tx) => put(tx, user, { at: 2000, data: "QUFB" }));
    const first = await record();
    await db.as(user, (tx) => put(tx, user, { at: 1999, data: "T0xE" }));
    await db.as(user, (tx) => put(tx, user, { at: 2000, data: "U0FN" }));
    expect(await record()).toEqual(first);
    await db.as(user, (tx) => put(tx, user, { at: 2001, data: "TkVX", deleted: true }));
    const next = await record();
    expect(next).toMatchObject({ data: "TkVX", deleted: true, updated_at: 2001 });
    expect(Number(next.seq)).toBeGreaterThan(Number(first.seq));
  });

  it("skips only the old ones in a mixed batch", async () => {
    const ids = [1, 2, 3].map((n) => `cccccccc-0000-4000-8000-00000000000${n}`);
    await db.as(user, async (tx) => {
      for (const id of ids) await put(tx, user, { id, at: 100 });
    });
    const batch = `insert into public.sync_records (user_id, id, key_id, type, updated_at, deleted, iv, data)
      select $1, id, $2, 'plan', at, false, $3, 'TkVX' from (values ('${ids[0]}'::uuid, 101), ('${ids[1]}', 99), ('${ids[2]}', 101)) v (id, at)
      on conflict (user_id, id) do update set updated_at = excluded.updated_at, data = excluded.data`;
    await db.as(user, (tx) => tx.query(batch, [user, KEY_1, IV]));
    const { rows } = await db.pg.query<Row>(
      "select data from public.sync_records where id = any($1) order by id",
      [ids],
    );
    expect(rows.map((r) => r.data)).toEqual(["TkVX", "QUJD", "TkVX"]);
  });

  it("numbers changes itself, whatever a device says", async () => {
    const highest = async () =>
      Number((await db.pg.query<{ n: string }>("select max(seq) n from public.sync_records")).rows[0].n);
    const before = await highest();
    await db.as(user, (tx) =>
      tx.query(
        `insert into public.sync_records values ($1, gen_random_uuid(), $2, 'plan', 5, false, $3, 'QUJD', 1)`,
        [user, KEY_1, IV],
      ),
    );
    await db.as(user, (tx) =>
      tx.query("update public.sync_records set seq = 1, updated_at = 99999 where id = $1", [RECORD]),
    );
    const { rows } = await db.pg.query("select 1 from public.sync_records where seq <= 1");
    expect(rows).toEqual([]);
    expect(Number((await record()).seq)).toBeGreaterThan(before);
  });
});

describe("what gets in", () => {
  let db: SyncDb;
  let user: string;
  beforeAll(async () => {
    db = await openSyncDb();
    user = await db.addUser();
    await db.as(user, (tx) => addKeys(tx, user));
  });
  afterAll(() => db.pg.close());

  it("isn't plain text", async () => {
    const attempts = [
      { data: '{"merchant":"Nike"}' },
      { data: "Nike, 120.00" },
      { data: "" },
      { iv: "short" },
      { type: "Nike Air" },
      { type: "" },
      { at: -1 },
      { at: 9_007_199_254_740_991 },
      { data: "A".repeat(200_001) },
    ];
    for (const bad of attempts) {
      await expect(db.as(user, (tx) => put(tx, user, bad)), JSON.stringify(bad).slice(0, 60)).rejects.toThrow(
        /violates check constraint/,
      );
    }
    await expect(db.as(user, (tx) => put(tx, user, { id: "plan-1" }))).rejects.toThrow(/uuid/);
  });

  it("isn't a weakly wrapped key, or the wrong size for one", async () => {
    const other = await db.addUser();
    const columns = [other, KEY_1, 1, SALT, 600_000, IV, WRAPPED, SALT, IV, WRAPPED];
    const insert = (values: (string | number)[]) =>
      db.as(other, (tx) =>
        tx.query("insert into public.sync_keys values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)", values),
      );
    const bad: [number, string | number][] = [
      [3, "short"],
      [4, 599_999],
      [5, "correct horse"],
      [6, WRAPPED.slice(1)],
      [6, "orbit lantern pickle granite"],
      [9, `${WRAPPED}A`],
    ];
    for (const [at, value] of bad) {
      await expect(insert(columns.with(at, value)), `${at}: ${value}`).rejects.toThrow(/check constraint/);
    }
    await insert(columns);
  });

  it("isn't encrypted with a key the account no longer has", async () => {
    await expect(db.as(user, (tx) => put(tx, user, { keyId: KEY_2 }))).rejects.toThrow(/foreign key/);
  });

  it("stops at 20 MB for one account, and leaves others alone", async () => {
    const big = await db.addUser();
    await db.as(big, (tx) => addKeys(tx, big));
    const fill = (rows: number) =>
      db.as(big, (tx) =>
        tx.query(
          `insert into public.sync_records (user_id, id, key_id, type, updated_at, deleted, iv, data)
           select $1, gen_random_uuid(), $2, 'plan', 1, false, $3, repeat('A', 200000) from generate_series(1, $4)`,
          [big, KEY_1, IV, rows],
        ),
      );
    await fill(100);
    await expect(fill(1)).rejects.toThrow("This account is full.");
    await db.as(user, (tx) => put(tx, user, { at: 77 }));
  });
});

describe("starting sync over", () => {
  it("takes the old records with the old key, and nobody else's", async () => {
    const db = await openSyncDb();
    const [a, b] = [await db.addUser(), await db.addUser()];
    for (const user of [a, b]) {
      await db.as(user, async (tx) => {
        await addKeys(tx, user);
        await put(tx, user);
      });
    }
    await db.as(a, (tx) => tx.query("delete from public.sync_keys where user_id = $1", [a]));
    const left = await db.pg.query<Row>("select user_id from public.sync_records");
    expect(left.rows.map((r) => r.user_id)).toEqual([b]);
    await db.as(a, async (tx) => {
      await addKeys(tx, a, KEY_2);
      await put(tx, a, { keyId: KEY_2 });
    });
    // A device still on the old key can't write into the new copy.
    await expect(db.as(a, (tx) => put(tx, a, { at: 5000, keyId: KEY_1 }))).rejects.toThrow(/foreign key/);
    await db.pg.close();
  });
});

describe("deleting an account", () => {
  let db: SyncDb;
  let a: string;
  let b: string;
  beforeAll(async () => {
    db = await openSyncDb();
    a = await db.addUser("a@example.com");
    b = await db.addUser("b@example.com");
    for (const user of [a, b]) {
      await db.as(user, async (tx) => {
        await addKeys(tx, user);
        await put(tx, user);
      });
    }
  });
  afterAll(() => db.pg.close());

  const owners = async (table: string, column = "user_id") =>
    (await db.pg.query<Row>(`select ${column} as id from ${table}`)).rows.map((r) => r.id);

  it("removes only the caller: keys, records, sessions and sign-in", async () => {
    await db.as(a, (tx) => tx.query("select public.delete_my_account()"));
    expect(await owners("public.sync_keys")).toEqual([b]);
    expect(await owners("public.sync_records")).toEqual([b]);
    expect(await owners("auth.sessions")).toEqual([b]);
    expect(await owners("auth.users", "id")).toEqual([b]);
  });

  it("is safe to ask for twice, if the first answer got lost", async () => {
    await db.as(a, (tx) => tx.query("select public.delete_my_account()"));
    expect(await owners("auth.users", "id")).toEqual([b]);
  });

  it("leaves nothing a leftover sign-in could write to", async () => {
    // A session token outlives the account by up to an hour.
    await expect(db.as(a, (tx) => addKeys(tx, a))).rejects.toThrow(/foreign key/);
    await expect(db.as(a, (tx) => put(tx, a))).rejects.toThrow(/foreign key/);
  });

  it("can't be told who to delete", async () => {
    await expect(
      db.as(b, (tx) => tx.query("select public.delete_my_account($1::uuid)", [b])),
    ).rejects.toThrow(/does not exist/);
  });

  it("can't be tricked by a lookalike in another schema", async () => {
    await db.pg.exec(`
      create schema lookalike;
      create function lookalike.uid() returns uuid language sql as $$ select '${b}'::uuid $$;
      create table lookalike.sync_keys (user_id uuid);
      grant usage on schema lookalike to authenticated;
      grant all on lookalike.sync_keys to authenticated;
    `);
    const c = await db.addUser("c@example.com");
    await db.as(c, async (tx) => {
      await tx.exec("set local search_path = lookalike, pg_temp, public");
      await tx.exec("create temp table users (id uuid)");
      await tx.query("select public.delete_my_account()");
    });
    expect(await owners("auth.users", "id")).toEqual([b]);
  });

  it("clears the caller's part of the sign-in log, and nobody else's", async () => {
    const c = await db.addUser("c@example.com");
    const entries = [
      { actor_id: c, actor_username: "c@example.com", action: "user_signedup" },
      { actor_id: c, actor_username: "c@example.com", action: "login" },
      { actor_id: b, actor_username: "b@example.com", action: "login" },
    ];
    for (const entry of entries) {
      await db.pg.query("insert into auth.audit_log_entries (payload) values ($1)", [entry]);
    }
    await db.as(c, (tx) => tx.query("select public.delete_my_account()"));
    expect(await owners("auth.audit_log_entries", "payload ->> 'actor_username'")).toEqual(["b@example.com"]);
  });

  it("still deletes the account where that log is off limits, or doesn't exist", async () => {
    for (const change of [
      "revoke delete on auth.audit_log_entries from sql_editor",
      "drop table auth.audit_log_entries",
    ]) {
      const other = await openSyncDb();
      await other.pg.exec(change);
      const c = await other.addUser("c@example.com");
      await other.as(c, (tx) => tx.query("select public.delete_my_account()"));
      expect((await other.pg.query("select id from auth.users")).rows, change).toEqual([]);
      const checks = (await other.migrate()).filter((check) => check.result !== "ok");
      expect(checks.map((check) => check.check), change).toEqual(
        change.startsWith("drop") ? [] : ["Deleting an account clears its sign-in log"],
      );
      await other.pg.close();
    }
  });

  it("fails as a whole if the sign-in can't be deleted", async () => {
    const c = await db.addUser("c@example.com");
    await db.as(c, async (tx) => {
      await addKeys(tx, c);
      await put(tx, c);
    });
    // As if the project didn't let the function's owner past auth.users' RLS.
    await db.pg.exec("alter role sql_editor nobypassrls");
    await expect(db.as(c, (tx) => tx.query("select public.delete_my_account()"))).rejects.toThrow(
      /row-level security/,
    );
    await db.pg.exec("alter role sql_editor bypassrls");
    expect(await owners("public.sync_records")).toContain(c);
    expect(await owners("auth.users", "id")).toContain(c);
  });
});
