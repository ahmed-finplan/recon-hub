// Recon Hub CORS proxy (Odoo + Daftra) — deploy on YOUR free Cloudflare Workers account.
// Read-only: Odoo authenticate + search_read/read/search/search_count/fields_get;
// Daftra GET only on https://<sub>.daftra.com/api2|v2 paths, apikey header passed through.
// The API key passes through in the request body only; nothing is stored or logged here.
const ORIGINS = new Set(['https://ahmed-finplan.github.io','http://localhost:8000','http://127.0.0.1:8000']);
const READ_METHODS = new Set(['search_read','read','search','search_count','fields_get']);
function cors(origin){return {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin','Cache-Control':'no-store'};}
function json(obj,status,origin){return new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json',...cors(origin)}});}
export default { async fetch(req){
  const origin=req.headers.get('Origin')||'';
  if(!ORIGINS.has(origin)) return json({error:'origin not allowed'},403,origin||'null');
  if(req.method==='OPTIONS') return new Response(null,{status:204,headers:cors(origin)});
  if(req.method!=='POST') return json({error:'POST only'},405,origin);
  let body; try{body=await req.json();}catch(e){return json({error:'bad json'},400,origin);}
  let target; try{target=new URL(body.target);}catch(e){return json({error:'bad target'},400,origin);}
  if(body.zoho){ // Zoho OAuth token exchange only: accounts.zoho.<dc>/oauth/v2/token, form passed through, secrets never stored/logged
    if(target.protocol!=='https:'||!/^accounts\.zoho\.[a-z.]+$/.test(target.hostname)||target.pathname!=='/oauth/v2/token') return json({error:'zoho target must be https://accounts.zoho.<dc>/oauth/v2/token'},400,origin);
    const form=new URLSearchParams(body.form||{}).toString(); if(!form) return json({error:'missing form'},400,origin);
    const r=await fetch(target.toString(),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:form,redirect:'error'});
    return json(await r.json().catch(()=>({error:'bad zoho response'})),r.status,origin); }
  if(target.protocol!=='https:'||target.username||target.password||(target.pathname!=='/jsonrpc'&&!body.daftra)) return json({error:'target must be https://<odoo-host>/jsonrpc'},400,origin);
  if(body.daftra){ // Daftra read-only: GET only, daftra host only, key in header only, never stored/logged
    if(!/\.daftra\.com$/.test(target.hostname)||!/^\/(api2|v2)\//.test(target.pathname)) return json({error:'daftra target must be https://<sub>.daftra.com/api2/...'},400,origin);
    const key=String(body.apikey||''); if(!key) return json({error:'missing apikey'},400,origin);
    const r=await fetch(target.toString(),{method:'GET',headers:{apikey:key,Accept:'application/json'},redirect:'error'});
    const text=await r.text();
    return new Response(text,{status:r.status,headers:{'Content-Type':'application/json',...cors(origin)}});
  }
  const p=body.payload&&body.payload.params;
  if(!p||!Array.isArray(p.args)) return json({error:'bad payload'},400,origin);
  const okAuth=p.service==='common'&&p.method==='authenticate';
  const okRead=p.service==='object'&&p.method==='execute_kw'&&READ_METHODS.has(p.args[4]);
  if(!okAuth&&!okRead) return json({error:'read-only proxy: method not allowed'},403,origin);
  const r=await fetch(target.toString(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body.payload),redirect:'error'});
  const text=await r.text();
  return new Response(text,{status:r.status,headers:{'Content-Type':'application/json',...cors(origin)}});
}};
