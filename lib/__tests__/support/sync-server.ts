import type { Transaction } from "@electric-sql/pglite";
import type { SyncDb } from "./sync-db";

/*
 * The slice of Supabase's REST API that sync uses, answered by a real
 * Postgres (sync-db.ts). Requests come from the real supabase-js, so the
 * SQL, the permissions and the wire format are all the ones that ship. Only
 * the web server in the middle is a stand-in. For tests only.
 */

export interface RestRequest {
  method: string;
  url: URL;
  headers: Headers;
  body: string;
}

export interface RestAnswer {
  status: number;
  body: string;
}

/** A sign-in token that says who it's for. The stand-in doesn't check signatures. */
export function tokenFor(userId: string, expiresInSeconds = 3600): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [
    part({ alg: "HS256", typ: "JWT" }),
    part({ sub: userId, role: "authenticated", iat: now, exp: now + expiresInSeconds }),
    "signature",
  ].join(".");
}

const answer = (status: number, body?: unknown): RestAnswer => ({
  status,
  body: body === undefined ? "" : JSON.stringify(body),
});

const failure = (status: number, code: string, message: string) =>
  answer(status, { code, message, details: null, hint: null });

/** As PostgREST maps them (docs: PostgREST error codes). */
function statusFor(code: string, signedIn: boolean): number {
  if (code === "42501") return signedIn ? 403 : 401;
  if (code === "23503" || code === "23505") return 409;
  if (code === "42P01") return 404;
  if (/^(53|54|57|08|40)/.test(code)) return 500;
  return 400;
}

const NAME = /^[a-z_]+$/;
const name = (text: string) => {
  if (!NAME.test(text)) throw new Error(`unexpected name in a request: ${text}`);
  return `"${text}"`;
};
const names = (text: string) => text.split(",").map((n) => name(n.trim().replaceAll('"', "")));

const NOT_FILTERS = new Set(["select", "order", "limit", "columns", "on_conflict"]);
const OPERATORS: Record<string, string> = { eq: "=", gt: ">" };

/** `?user_id=eq.…&seq=gt.5` as SQL, the values kept apart. */
function where(params: URLSearchParams, values: unknown[]): string {
  const tests = [...params].flatMap(([column, test]) => {
    if (NOT_FILTERS.has(column)) return [];
    const at = test.indexOf(".");
    const operator = OPERATORS[test.slice(0, at)];
    if (!operator) throw new Error(`unexpected filter: ${column}=${test}`);
    values.push(test.slice(at + 1));
    return [`${name(column)} ${operator} $${values.length}`];
  });
  return tests.length > 0 ? `where ${tests.join(" and ")}` : "";
}

async function run(tx: Transaction, { method, url, headers, body }: RestRequest): Promise<RestAnswer> {
  const path = url.pathname.replace("/rest/v1/", "");
  if (path.startsWith("rpc/")) {
    await tx.query(`select public.${name(path.slice(4))}()`);
    return answer(204);
  }

  const table = `public.${name(path)}`;
  const params = url.searchParams;
  const values: unknown[] = [];
  const rows = async (sql: string) =>
    (await tx.query<{ rows: unknown }>(sql, values)).rows[0].rows;

  if (method === "GET") {
    const wanted = params.get("select") ?? "*";
    const columns = wanted === "*" ? "*" : names(wanted).join(", ");
    // Postgres promises no order unless it's asked for one, so neither does this.
    const order = params.get("order")?.split(".") ?? [];
    const limit = Math.min(Number(params.get("limit") ?? 1000), 1000);
    return answer(
      200,
      await rows(`select coalesce(json_agg(t), '[]') as rows from (
        select ${columns} from ${table} ${where(params, values)}
        order by ${order.length ? `${name(order[0])} ${order[1] === "desc" ? "desc" : "asc"}` : "random()"}
        limit ${limit}) t`),
    );
  }

  const prefer = headers.get("prefer") ?? "";
  if (method === "POST") {
    const list: unknown[] = [JSON.parse(body)].flat();
    const given = names(params.get("columns") ?? Object.keys(list[0] as object).join(","));
    const conflict = params.get("on_conflict");
    const merge = prefer.includes("resolution=merge-duplicates") && conflict;
    await tx.query(
      `insert into ${table} (${given.join(", ")})
       select ${given.join(", ")} from json_populate_recordset(null::${table}, $1::json)
       ${merge ? `on conflict (${names(conflict).join(", ")}) do update set ${given.map((c) => `${c} = excluded.${c}`).join(", ")}` : ""}`,
      [JSON.stringify(list)],
    );
    return answer(201);
  }

  if (method === "PATCH") {
    const changes = JSON.parse(body) as Record<string, unknown>;
    values.push(JSON.stringify(changes));
    const set = Object.keys(changes).map((c) => `${name(c)} = v.${name(c)}`);
    const sql = `update ${table} t set ${set.join(", ")}
      from json_populate_record(null::${table}, $1::json) v ${where(params, values).replaceAll(/"(user_id|key_id)" =/g, 't."$1" =')}`;
    if (!prefer.includes("return=representation")) {
      await tx.query(sql, values);
      return answer(204);
    }
    const back = names(params.get("select")!).map((c) => `t.${c}`);
    return answer(200, (await tx.query(`${sql} returning ${back.join(", ")}`, values)).rows);
  }

  if (method === "DELETE") {
    await tx.query(`delete from ${table} ${where(params, values)}`, values);
    return answer(204);
  }
  throw new Error(`unexpected request: ${method} ${url}`);
}

export async function restServer(db: SyncDb, request: RestRequest): Promise<RestAnswer> {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  let userId: string | null = null;
  if (token.split(".").length === 3) {
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    if (claims.exp * 1000 < Date.now()) return failure(401, "PGRST303", "JWT expired");
    userId = claims.sub;
  }

  // The API answers for a missing table itself, before asking the database.
  const path = request.url.pathname.replace("/rest/v1/", "");
  const found = path.startsWith("rpc/")
    ? await db.pg.query("select 1 from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace", [path.slice(4)])
    : await db.pg.query("select 1 from pg_tables where schemaname = 'public' and tablename = $1", [path]);
  if (found.rows.length === 0) {
    return path.startsWith("rpc/")
      ? failure(404, "PGRST202", `Could not find the function public.${path.slice(4)} in the schema cache`)
      : failure(404, "PGRST205", `Could not find the table 'public.${path}' in the schema cache`);
  }

  try {
    return await db.as(userId, (tx) => run(tx, request));
  } catch (error) {
    const { code, message } = error as { code?: string; message: string };
    if (!code) throw error;
    return failure(statusFor(code, userId !== null), code, message);
  }
}
