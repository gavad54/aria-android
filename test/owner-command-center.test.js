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

test("new modules are registered as drafts and create an audit event", async () => {
  const calls=[];
  const pool={query:async(sql,params)=>{calls.push({sql,params});if(sql.includes("INSERT INTO aria_product_modules"))return{rows:[{module_key:params[0],name:params[1],status:"draft"}],rowCount:1};return{rows:[],rowCount:1};}};
  const res=responseRecorder();
  await handleOwnerCenter(request("POST",{module_key:"new-module",name:"گزارش‌ساز",description:"گزارش‌های تحلیلی",category:"analytics",dependencies:[]}),res,new URL("http://localhost/api/owner/modules"),pool,{sub:"42"});
  assert.equal(res.status,201);
  assert.equal(JSON.parse(res.body).module.status,"draft");
  assert.equal(calls.length,2);
  assert.match(calls[1].sql,/INSERT INTO aria_owner_audit/);
});

test("revenue engines cannot link to unregistered modules", async () => {
  let inserts=0;
  const pool={query:async(sql)=>{if(sql.includes("SELECT module_key FROM aria_product_modules"))return{rows:[],rowCount:0};if(sql.includes("INSERT INTO aria_revenue_engines"))inserts++;return{rows:[],rowCount:0};}};
  const res=responseRecorder();
  await handleOwnerCenter(request("POST",{engine_key:"annual-support",name:"پشتیبانی سالانه",revenue_model:"subscription",pricing_unit:"year",linked_module_keys:["missing-module"]}),res,new URL("http://localhost/api/owner/revenue-engines"),pool,{sub:"42"});
  assert.equal(res.status,422);
  assert.equal(inserts,0);
});

test("AI dependency analysis records missing links without production side effects", async () => {
  const findings=[];
  const pool={query:async(sql)=>{
    if(sql.includes("SELECT module_key,status,dependencies"))return{rows:[{module_key:"module-a",dependencies:["missing-module"]}]};
    if(sql.includes("SELECT engine_key,status,linked_module_keys"))return{rows:[{engine_key:"engine-a",linked_module_keys:["missing-module"]}]};
    if(sql.includes("INSERT INTO aria_ai_findings")){findings.push(sql);return{rows:[],rowCount:1};}
    throw new Error("Unexpected query");
  }};
  const res=responseRecorder();
  await handleOwnerCenter(request("POST",{}),res,new URL("http://localhost/api/ai-command/analyze"),pool,{sub:"42"});
  const payload=JSON.parse(res.body);
  assert.equal(res.status,200);
  assert.equal(payload.analyzed,true);
  assert.equal(payload.findingsCreated,2);
  assert.equal(findings.length,2);
  assert.equal(payload.findings.some(item=>item.severity==="high"),true);
});
