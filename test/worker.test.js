import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const call = (path, env = { TOKEN: "s3cret" }, init = {}) => worker.fetch(new Request("https://w.example" + path, init), env);

const authed = { headers: { "x-token": "s3cret" } };

test("auth required", async () => {
  assert.equal((await call("/?url=https://a.example.com")).status, 401);
  assert.equal((await call("/?url=https://a.example.com", undefined, { headers: { "x-token": "wrong" } })).status, 401);
});
test("token in query string is refused even when correct", async () => {
  assert.equal((await call("/?url=https://a.example.com&token=s3cret")).status, 401);
  assert.equal((await call("/?token=s3cret&url=https://127.0.0.1/")).status, 401);
});
test("POST refused", async () => {
  assert.equal((await call("/", undefined, { method: "POST" })).status, 405);
});
test("unconfigured refuses", async () => {
  assert.equal((await call("/?url=x", {})).status, 500);
});
test("private target 400", async () => {
  assert.equal((await call("/?url=https://127.0.0.1/", undefined, authed)).status, 400);
});
test("missing url 400", async () => {
  assert.equal((await call("/", undefined, authed)).status, 400);
});
