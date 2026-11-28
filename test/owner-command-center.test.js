"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");

process.env.ARIA_OWNER_USER_IDS = "42";
const { handleOwnerCenter } = require("../owner-command-center");

function responseRecorder() {
  return { status: null, headers: null, body: "", writeHead(status, headers) { this.status=status; this.headers=headers; }, end(body="") { this.body=body; } };
}
function request(method="GET", body={}) {
  return { method, async *[Symbol.asyncIterator]() { if(method!=="GET"&&method!=="HEAD") yield Buffer.from(JSON.stringify(body)); } };
}
test("owner APIs reject unauthenticated requests before touching the database", async () => {
  let queries=0; const pool={query:async()=>{queries++;throw Error("must not query");}};
  const res=responseRecorder();
  const handled=await handleOwnerCenter(request(),res,new URL("http://localhost/api/owner/profile"),pool,null);
  assert.equal(handled,true); assert.equal(res.status,401); assert.equal(JSON.parse(res.body).error,"ابتدا وارد حساب شوید."); assert.equal(queries,0);
});
test("owner APIs reject authenticated users outside the owner allowlist", async () => {
  let queries=0; const pool={query:async()=>{queries++;throw Error("must not query");}};
  const res=responseRecorder();
  const handled=await handleOwnerCenter(request(),res,new URL("http://localhost/api/owner/profile"),pool,{sub:"43"});
  assert.equal(handled,true); assert.equal(res.status,403); assert.equal(queries,0);
});
test("owner profile is available only to the configured product owner", async () => {
  const res=responseRecorder();
  const handled=await handleOwnerCenter(request(),res,new URL("http://localhost/api/owner/profile"),{query:async()=>{throw Error("profile must not query");}},{sub:"42",email:"owner@example.test"});
  assert.equal(handled,true); assert.equal(res.status,200);
  const payload=JSON.parse(res.body); assert.equal(payload.product,"ARIA"); assert.equal(payload.ownerUserId,"42"); assert.ok(payload.capabilities.includes("modules.manage"));
});
test("module activation requires explicit owner approval", async () => {
  let queries=0; const pool={query:async()=>{queries++;throw Error("activation must not run");}};
  const res=responseRecorder();
  const handled=await handleOwnerCenter(request("PATCH",{status:"enabled"}),res,new URL("http://localhost/api/owner/modules/new-module"),pool,{sub:"42"});
  assert.equal(handled,true); assert.equal(res.status,409); assert.equal(JSON.parse(res.body).error,"فعال‌سازی نیازمند تأیید صریح مالک است."); assert.equal(queries,0);
});

const fs = require("node:fs");
const path = require("node:path");

test("owner dashboard uses a same-origin external script compatible with the application CSP", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "owner-center.html"), "utf8");
  assert.match(html, /<script src="\/owner-center\.js" defer><\/script>/);
  assert.doesNotMatch(html, /<script>\s*[^<]/);
});
