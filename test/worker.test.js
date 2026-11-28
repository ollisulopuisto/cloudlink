import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const call = (path, env = { TOKEN: "s3cret" }, init = {}) => worker.fetch(new Request("https://w.example" + path, init), env);

test("auth required", async () => {
  assert.equal((await call("/?url=https://a.example.com")).status, 401);
  assert.equal((await call("/?url=https://a.example.com&token=wrong")).status, 401);
});
test("POST refused", async () => {
  assert.equal((await call("/", undefined, { method: "POST" })).status, 405);
});
test("unconfigured refuses", async () => {
  assert.equal((await call("/?url=x", {})).status, 500);
});
test("private target 400", async () => {
  assert.equal((await call("/?url=https://127.0.0.1/&token=s3cret")).status, 400);
});
test("missing url 400", async () => {
  assert.equal((await call("/?token=s3cret")).status, 400);
});
