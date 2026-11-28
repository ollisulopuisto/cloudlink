import { resolveChain } from "./resolve.js";

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export default {
  async fetch(request, env) {
    if (request.method !== "GET") return json({ error: "GET only" }, 405);
    if (!env.TOKEN) return json({ error: "server not configured" }, 500);
    const url = new URL(request.url);
    const given = request.headers.get("x-token") || url.searchParams.get("token") || "";
    if (!safeEqual(given, env.TOKEN)) return json({ error: "unauthorized" }, 401);
    const target = url.searchParams.get("url");
    if (!target || target.length > 4000) return json({ error: "missing or too long url" }, 400);
    const result = await resolveChain(target);
    if (result.error) return json(result, 400);
    return json(result);
  },
};
