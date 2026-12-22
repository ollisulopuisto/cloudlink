// Follows redirects with HEAD only, one hop at a time. Never sends GET or POST to the target.
// Stops at the first hop that is not a redirect (including 405 or a fetch error) and returns that URL.
export const MAX_HOPS = 10;
export const HOP_TIMEOUT_MS = 5000;

const IPV4_RE = /^\d+\.\d+\.\d+\.\d+$/;
const INT_IP_RE = /^(0x[0-9a-f]+|\d+)$/i;
const HEAD_HEADERS = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) cloudlink" };

export function isBlockedHost(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (h.includes(":")) return true; // any IPv6 literal
  if (IPV4_RE.test(h)) return true; // any IPv4 literal
  if (INT_IP_RE.test(h)) return true; // integer/hex IP forms
  if (!h.includes(".")) return true; // single-label names
  return false;
}

// Accepts a string or an already-parsed URL (redirect hops pass the URL object
// through instead of serializing to a string and re-parsing it next hop).
export function validateUrl(raw) {
  let u;
  if (raw instanceof URL) u = raw;
  else try { u = new URL(raw); } catch { return { ok: false, error: "invalid url" }; }
  if (u.protocol !== "https:") return { ok: false, error: "https only" };
  if (u.username || u.password) return { ok: false, error: "credentials in url not allowed" };
  if (u.port && u.port !== "443") return { ok: false, error: "port not allowed" };
  if (isBlockedHost(u.hostname)) return { ok: false, error: "host not allowed" };
  return { ok: true, url: u };
}

// fetchFn is injectable for tests. Returns {chain:[{url,status}], final, stopped?}
export async function resolveChain(input, fetchFn = fetch) {
  const chain = [];
  let current = input;
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const v = validateUrl(current);
    if (!v.ok) {
      if (hop === 0) return { error: v.error };
      return { chain, final: chain[chain.length - 1].url, stopped: `blocked next hop: ${v.error}` };
    }
    const href = v.url.href;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), HOP_TIMEOUT_MS);
    let res;
    try {
      res = await fetchFn(href, { method: "HEAD", redirect: "manual", signal: ctrl.signal, headers: HEAD_HEADERS });
    } catch (e) {
      clearTimeout(t);
      chain.push({ url: href, status: 0 });
      return { chain, final: href, stopped: "fetch failed or timed out" };
    }
    clearTimeout(t);
    try { await res.body?.cancel(); } catch {}
    chain.push({ url: href, status: res.status });
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      try { current = new URL(loc, v.url); } catch { return { chain, final: href, stopped: "bad redirect" }; }
      continue;
    }
    if (res.status === 405 || res.status === 501) return { chain, final: href, stopped: "HEAD not supported by this hop" };
    return { chain, final: href };
  }
  return { chain, final: chain[chain.length - 1].url, stopped: "hop cap reached" };
}
