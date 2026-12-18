const NAME_MAX = 24;
const BODY_MAX = 500;
const LIST_LIMIT = 200;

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

    if (url.pathname === "/api/mutts") {
      if (request.method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT name, body, created_at AS ts FROM mutts ORDER BY created_at DESC, id DESC LIMIT ?"
        )
          .bind(LIST_LIMIT)
          .all();
        return json(results);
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

        const ts = Date.now();
        await env.DB.prepare(
          "INSERT INTO mutts (name, body, created_at) VALUES (?, ?, ?)"
        )
          .bind(name, body, ts)
          .run();
        return json({ name, body, ts }, 201);
      }

      return json({ error: "method not allowed" }, 405);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "not found" }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
