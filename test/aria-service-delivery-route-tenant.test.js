"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("all persisted service-case transitions receive the authenticated tenant context", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "backend", "aria_expansion_runtime.cjs"), "utf8");
  const calls = [...source.matchAll(/transitionServiceCase\([^;]+?\);/gs)].map(match => match[0]);
  assert.equal(calls.length, 4, "quote, quality submit, quality result and explicit transition routes must be covered");
  const authenticatedTenantDerivations = [...source.matchAll(/const tenantId = String\(user\.sub\);/g)];
  assert.ok(
    authenticatedTenantDerivations.length >= calls.length,
    "each persisted transition must be backed by authenticated tenant derivation in its route"
  );
  for (const call of calls) {
    assert.match(
      call,
      /\btenantId\s*(?=[:,}])/,
      "every transition actor must pass tenantId as an explicit or shorthand object property"
    );
  }
});
