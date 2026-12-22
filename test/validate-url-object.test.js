import test from "node:test";
import assert from "node:assert/strict";
import { validateUrl } from "../src/resolve.js";

// Differential test for the Bolt change: redirect hops now pass the parsed
// URL object to validateUrl instead of serializing it and re-parsing.
// Invariant: validateUrl(new URL(s)) decides exactly as validateUrl(s),
// including the error string, over generated host/scheme/port/credential
// combinations (deterministic enumeration, no RNG).
test("validateUrl(URL object) matches validateUrl(string)", () => {
  const schemes = ["https", "http", "ftp"];
  const hosts = [
    "a.example.com", "sub.domain.co.uk", "localhost", "x.localhost",
    "printer.local", "svc.internal", "127.0.0.1", "10.0.0.1",
    "2130706433", "0x7f000001", "intranet", "example.com.",
    "a-b.example-1.com",
  ];
  const ports = ["", ":443", ":8443"];
  const creds = ["", "user:pass@"];
  const paths = ["/", "/x?y=1&z=%20", "/a/b#frag"];
  let cases = 0;
  for (const scheme of schemes)
    for (const host of hosts)
      for (const port of ports)
        for (const cred of creds)
          for (const path of paths) {
            const s = `${scheme}://${cred}${host}${port}${path}`;
            const fromString = validateUrl(s);
            const fromObject = validateUrl(new URL(s));
            assert.equal(fromObject.ok, fromString.ok, s);
            assert.equal(fromObject.error, fromString.error, s);
            if (fromString.ok)
              assert.equal(fromObject.url.href, fromString.url.href, s);
            cases++;
          }
  assert.equal(cases, schemes.length * hosts.length * ports.length * creds.length * paths.length);
});
