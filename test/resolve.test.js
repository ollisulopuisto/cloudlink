import test from "node:test";
import assert from "node:assert/strict";
import { resolveChain, validateUrl, MAX_HOPS } from "../src/resolve.js";

const mk = (map) => async (u) => {
  const e = map[u];
  if (!e) throw new Error("unexpected " + u);
  return new Response(null, { status: e.status, headers: e.loc ? { location: e.loc } : {} });
};

test("rejects non-https, ips, localhost, creds, ports", () => {
  for (const u of ["http://a.com/", "https://127.0.0.1/", "https://10.0.0.1/", "https://localhost/", "https://[::1]/",
    "https://user:p@a.com/", "https://a.com:8443/", "https://2130706433/", "https://intranet/", "https://localhost./", "https://127.0.0.1./", "ftp://a.com", "nonsense"])
    assert.equal(validateUrl(u).ok, false, u);
  assert.equal(validateUrl("https://a.example.com/x?y=1").ok, true);
});

test("follows chain to final", async () => {
  const r = await resolveChain("https://t.example.com/a", mk({
    "https://t.example.com/a": { status: 302, loc: "https://b.example.com/u?x=1" },
    "https://b.example.com/u?x=1": { status: 301, loc: "/final" },
    "https://b.example.com/final": { status: 200 } }));
  assert.equal(r.final, "https://b.example.com/final");
  assert.equal(r.chain.length, 3);
});

test("stops at redirect to private host", async () => {
  const r = await resolveChain("https://t.example.com/a", mk({
    "https://t.example.com/a": { status: 302, loc: "https://169.254.169.254/x" } }));
  assert.equal(r.final, "https://t.example.com/a");
  assert.match(r.stopped, /blocked/);
});

test("stops at downgrade to http", async () => {
  const r = await resolveChain("https://t.example.com/a", mk({
    "https://t.example.com/a": { status: 302, loc: "http://x.example.com/" } }));
  assert.match(r.stopped, /https only/);
});

test("hop cap", async () => {
  const f = async (u) => new Response(null, { status: 302, headers: { location: u + "x" } });
  const r = await resolveChain("https://t.example.com/", f);
  assert.equal(r.stopped, "hop cap reached");
  assert.equal(r.chain.length, MAX_HOPS + 1);
});

test("only HEAD, manual redirect, on every hop", async () => {
  const seen = [];
  await resolveChain("https://t.example.com/a", async (u, o) => {
    seen.push(o);
    return seen.length < 3 ? new Response(null, { status: 302, headers: { location: u + "x" } }) : new Response(null, { status: 200 });
  });
  assert.equal(seen.length, 3);
  for (const o of seen) {
    assert.equal(o.method, "HEAD");
    assert.equal(o.redirect, "manual");
  }
});

test("405 on HEAD stops at that URL, no GET retry", async () => {
  const methods = [];
  const r = await resolveChain("https://t.example.com/a", async (u, o) => {
    methods.push(o.method);
    if (u === "https://t.example.com/a") return new Response(null, { status: 302, headers: { location: "https://b.example.com/u" } });
    return new Response(null, { status: 405 });
  });
  assert.deepEqual(methods, ["HEAD", "HEAD"]);
  assert.equal(r.final, "https://b.example.com/u");
  assert.match(r.stopped, /HEAD/);
});

test("tracker that only redirects on GET returns the tracker URL", async () => {
  const methods = [];
  const r = await resolveChain("https://track.example.com/c/1", async (u, o) => {
    methods.push(o.method);
    return o.method === "GET" ? new Response(null, { status: 302, headers: { location: "https://dest.example.com/" } }) : new Response(null, { status: 200 });
  });
  assert.deepEqual(methods, ["HEAD"]);
  assert.equal(r.final, "https://track.example.com/c/1");
});

test("initial invalid url returns error", async () => {
  assert.ok((await resolveChain("http://x.com")).error);
});

test("HEAD error on a later hop returns that hop's URL", async () => {
  const r = await resolveChain("https://t.example.com/a", async (u) => {
    if (u.endsWith("/a")) return new Response(null, { status: 302, headers: { location: "https://b.example.com/u" } });
    throw new Error("x");
  });
  assert.equal(r.final, "https://b.example.com/u");
  assert.match(r.stopped, /failed/);
});

test("fetch failure reported", async () => {
  const r = await resolveChain("https://t.example.com/", async () => { throw new Error("x"); });
  assert.match(r.stopped, /failed/);
});
