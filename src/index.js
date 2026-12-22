const NAME_MAX = 24;
const BODY_MAX = 500;
const LIST_LIMIT = 200; // v0: unparameterized GET returns up to this many (unchanged)
const PAGE_DEFAULT = 50; // /api/v1/mutts default page size
const PAGE_MAX = 200;

// ULID-format ids (Crockford base32, 26 chars) derived from the row itself:
// 10 chars of created_at (ms) + 16 chars of the integer rowid. No schema
// change, no backfill, stable for old and new rows, sortable by (ts, rowid).
const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function enc(n, len) {
  let out = "";
  for (let i = 0; i < len; i++) {
    out = B32[n % 32] + out;
    n = Math.floor(n / 32);
  }
  return out;
}

function dec(str) {
  let n = 0;
  for (const c of str) {
    const v = B32.indexOf(c);
    if (v < 0) return null;
    n = n * 32 + v;
  }
  return n;
}

function makeId(ts, rowid) {
  return enc(ts, 10) + enc(rowid, 16);
}

function parseCursor(raw) {
  if (typeof raw !== "string" || !/^[0-9A-HJKMNP-TV-Z]{26}$/i.test(raw)) return null;
  const up = raw.toUpperCase();
  return { ts: dec(up.slice(0, 10)), rowid: dec(up.slice(10)) };
}

function parseLimit(raw, dflt) {
  if (raw === null) return dflt;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.min(n, PAGE_MAX);
}

async function listMutts(env, url, v1) {
  const lp = url.searchParams.get("limit");
  const bp = url.searchParams.get("before");
  const paged = v1 || lp !== null || bp !== null;
  const limit = paged ? parseLimit(lp, PAGE_DEFAULT) : LIST_LIMIT;
  if (limit === null) return json({ error: "invalid limit" }, 400);
  let cur = null;
  if (bp !== null) {
    cur = parseCursor(bp);
    if (!cur) return json({ error: "invalid before" }, 400);
  }
  const sql =
    "SELECT id AS rowid, name, body, created_at AS ts FROM mutts" +
    (cur ? " WHERE (created_at < ? OR (created_at = ? AND id < ?))" : "") +
    " ORDER BY created_at DESC, id DESC LIMIT ?";
  const binds = cur ? [cur.ts, cur.ts, cur.rowid, limit + 1] : [limit + 1];
  const { results } = await env.DB.prepare(sql).bind(...binds).all();
  const more = results.length > limit;
  const rows = results.slice(0, limit).map((r) => ({
    id: makeId(r.ts, r.rowid),
    name: r.name,
    body: r.body,
    ts: r.ts,
  }));
  const headers = { "content-type": "application/json; charset=utf-8" };
  if (paged && more) headers["x-next-before"] = rows[rows.length - 1].id;
  return new Response(JSON.stringify(rows), { status: 200, headers });
}


function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function cleanName(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/^@+/, "").slice(0, NAME_MAX);
}

function cleanBody(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, BODY_MAX);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const v1 = url.pathname === "/api/v1/mutts";
    if (v1 || url.pathname === "/api/mutts") {
      if (request.method === "GET") {
        return listMutts(env, url, v1);
      }

      if (request.method === "POST") {
        let payload;
        try {
          payload = await request.json();
        } catch {
          return json({ error: "invalid json" }, 400);
        }
        const name = cleanName(payload.name);
        const body = cleanBody(payload.body);
        if (!name) return json({ error: "name required" }, 400);
        if (!body) return json({ error: "body required" }, 400);

        let crid = null;
        if (payload.client_request_id !== undefined && payload.client_request_id !== null) {
          crid = payload.client_request_id;
          if (typeof crid !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(crid)) {
            return json({ error: "invalid client_request_id" }, 400);
          }
        }

        const toOut = (r) => {
          const o = { name: r.name, body: r.body, ts: r.ts };
          if (r.rowid) o.id = makeId(r.ts, r.rowid); // additive field only
          return o;
        };
        const findExisting = () =>
          env.DB.prepare(
            "SELECT id AS rowid, name, body, created_at AS ts FROM mutts WHERE name = ? AND client_request_id = ?"
          )
            .bind(name, crid)
            .first();
        const replay = (ex) =>
          ex.body === body
            ? json(toOut(ex), 200) // same key + same body: original mutt
            : json({ error: "client_request_id reused with different body" }, 409);

        if (crid) {
          const ex = await findExisting();
          if (ex) return replay(ex);
        }

        const ts = Date.now();
        let res;
        try {
          res = crid
            ? await env.DB.prepare(
                "INSERT INTO mutts (name, body, created_at, client_request_id) VALUES (?, ?, ?, ?)"
              )
                .bind(name, body, ts, crid)
                .run()
            : await env.DB.prepare(
                "INSERT INTO mutts (name, body, created_at) VALUES (?, ?, ?)"
              )
                .bind(name, body, ts)
                .run();
        } catch (e) {
          // Concurrent duplicate lost the UNIQUE(name, client_request_id) race.
          if (crid) {
            const ex = await findExisting();
            if (ex) return replay(ex);
          }
          throw e;
        }
        let rowid = res.meta && res.meta.last_row_id;
        if (!rowid && crid) {
          // Fallback: resolve id via the indexed client_request_id so 201 == replay 200.
          const ex = await findExisting();
          if (ex) rowid = ex.rowid;
        }
        const out = { name, body, ts };
        if (rowid) out.id = makeId(ts, rowid); // additive field only
        return json(out, 201);
      }

      return json({ error: "method not allowed" }, 405);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "not found" }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
