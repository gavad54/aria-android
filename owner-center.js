"use strict";
(() => {
 const $=id=>document.getElementById(id);
 let token=sessionStorage.getItem("aria_owner_token")||"";
 $("token").value=token;
 function message(value){$("identity").textContent=String(value);}
 function list(value){return value.split(",").map(x=>x.trim()).filter(Boolean);}
 async function api(path,method="GET",data){
  const response=await fetch(path,{method,headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:data===undefined?undefined:JSON.stringify(data),cache:"no-store",credentials:"same-origin"});
  const payload=await response.json().catch(()=>({error:"پاسخ سرور JSON معتبر نیست."}));
  if(!response.ok)throw new Error(payload.error||("HTTP "+response.status));
  return payload;
 }
 async function refresh(){
  const [m,e,o,a]=await Promise.all([api("/api/owner/modules"),api("/api/owner/revenue-engines"),api("/api/ai-command/overview"),api("/api/owner/audit")]);
  $("modules").textContent=JSON.stringify(m.modules||[],null,2);
  $("engines").textContent=JSON.stringify(e.revenueEngines||[],null,2);
  $("audit").textContent=JSON.stringify(a.events||[],null,2);
  $("summary").textContent="وضعیت کلی: "+JSON.stringify({modules:o.modules,revenueEngines:o.revenueEngines,openFindings:o.openFindings,autonomousProductionChanges:o.autonomousProductionChanges},null,2);
 }
 async function connect(){
  token=$("token").value.trim();
  if(!token){message("توکن نشست را وارد کنید.");return;}
  try{
   const profile=await api("/api/owner/profile");
   sessionStorage.setItem("aria_owner_token",token);
   $("panel").classList.remove("hidden");
   message("اتصال موفق — "+profile.product+" — شناسه مالک: "+profile.ownerUserId);
   await refresh();
  }catch(error){token="";sessionStorage.removeItem("aria_owner_token");$("panel").classList.add("hidden");message(error.message);}
 }
 async function setStatus(type){
  const module=type==="module",key=$(module?"moduleStatusKey":"engineStatusKey").value.trim(),status=$(module?"moduleStatus":"engineStatus").value;
  if(!key){message("شناسه مورد نظر را وارد کنید.");return;}
  if(status==="enabled"&&!window.confirm("فعال‌سازی فقط پس از بررسی کامل و با مسئولیت مالک انجام می‌شود. تأیید می‌کنید؟"))return;
  try{
   const path="/api/owner/"+(module?"modules/":"revenue-engines/")+encodeURIComponent(key);
   await api(path,"PATCH",{status,owner_approved:status==="enabled"});
   message("وضعیت با موفقیت ثبت شد: "+key+" — "+status);
   await refresh();
  }catch(error){message(error.message);}
 }
 $("connect").addEventListener("click",connect);
 $("disconnect").addEventListener("click",()=>{token="";sessionStorage.removeItem("aria_owner_token");$("token").value="";$("panel").classList.add("hidden");message("اتصال قطع شد.");});
 $("refresh").addEventListener("click",()=>refresh().catch(error=>message(error.message)));
 $("addModule").addEventListener("click",async()=>{try{await api("/api/owner/modules","POST",{module_key:$("moduleKey").value,name:$("moduleName").value,description:$("moduleDesc").value,category:$("moduleCategory").value,dependencies:list($("moduleDeps").value)});message("ماژول به‌صورت پیش‌نویس ثبت شد.");await refresh();}catch(error){message(error.message);}});
 $("addEngine").addEventListener("click",async()=>{try{await api("/api/owner/revenue-engines","POST",{engine_key:$("engineKey").value,name:$("engineName").value,revenue_model:$("engineModel").value,pricing_unit:$("engineUnit").value,linked_module_keys:list($("engineModules").value)});message("موتور درآمدی به‌صورت پیش‌نویس ثبت شد.");await refresh();}catch(error){message(error.message);}});
 $("setModuleStatus").addEventListener("click",()=>setStatus("module"));
 $("setEngineStatus").addEventListener("click",()=>setStatus("engine"));
 $("analyze").addEventListener("click",async()=>{try{$("aiResult").textContent=JSON.stringify(await api("/api/ai-command/analyze","POST",{}),null,2);await refresh();}catch(error){message(error.message);}});
 $("findings").addEventListener("click",async()=>{try{$("aiResult").textContent=JSON.stringify(await api("/api/ai-command/findings"),null,2);}catch(error){message(error.message);}});
 if(token)connect();
})();
