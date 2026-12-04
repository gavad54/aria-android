"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("all persisted service-case transitions receive the authenticated tenant context", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "backend", "aria_expansion_runtime.cjs"), "utf8");
  const calls = [...source.matchAll(/transitionServiceCase\\([^;]+?\\);/gs)].map(match => match[0]);
  assert.equal(calls.length, 4, "quote, quality submit, quality result and explicit transition routes must be covered");
  assert.equal(
    [...source.matchAll(/const tenantId = String\\(user\\.sub\\);/g)].length,
    4,
    "each persisted transition route must derive its tenant from the authenticated user"
  );
  for (const call of calls) {
    assert.match(
      call,
      /\\btenantId\\s*(?=[:,}])/,
      "every transition actor must pass tenantId as an explicit or shorthand object property"
    );
  }
});
