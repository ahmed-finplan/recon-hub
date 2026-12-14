// Recon Hub CORS proxy (Odoo + Daftra + Zoho token exchange) — deploy on YOUR free Cloudflare Workers account.
// Read-only: Odoo authenticate + search_read/read/search/search_count/fields_get;
// Daftra GET only on https://<sub>.daftra.com/api2|v2 paths, apikey header passed through;
// Zoho OAuth token exchange only on https://accounts.zoho.<dc>/oauth/v2/token.
// Secrets pass through in the request body only; nothing is stored or logged here.
// z67: every response (including upstream failures) carries CORS headers — an
// unhandled upstream throw used to return a Cloudflare error page without CORS,
// which the browser reports only as "Failed to fetch".
const ORIGINS = new Set(['https://ahmed-finplan.github.io','http://localhost:8000','http://127.0.0.1:8000']);
const READ_METHODS = new Set(['search_read','read','search','search_count','fields_get']);
// z80: fixed Zoho data-centre whitelist — a loose accounts.zoho.<anything> pattern
// would accept accounts.zoho.evil.com and leak OAuth secrets to it.
// Odoo path intentionally accepts any https host (self-hosted Odoo), read-methods only.
const ZOHO_HOSTS = new Set(['accounts.zoho.com','accounts.zoho.eu','accounts.zoho.in','accounts.zoho.com.au','accounts.zoho.jp','accounts.zoho.sa','accounts.zoho.com.cn','accounts.zoho.ca']);
function cors(origin, req){
  const asked = (req && req.headers.get('Access-Control-Request-Headers')) || '';
  const allow = new Set(['content-type','authorization','apikey','accept','x-requested-with']);
  asked.split(',').forEach(h => { const t = h.trim().toLowerCase(); if (t) allow.add(t); });
  return {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers':[...allow].join(', '),'Access-Control-Max-Age':'86400',
    'Vary':'Origin, Access-Control-Request-Headers','Cache-Control':'no-store'};
}
function json(obj,status,origin,req){return new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json',...cors(origin,req)}});}
async function upstream(url, init, origin, req){
  let r;
  try { r = await fetch(url, init); }
  catch(e){ return json({error:'proxy upstream failed: '+(e && e.message || e)},502,origin,req); }
  if(r.status>=300&&r.status<400) return json({error:'proxy upstream redirect blocked: HTTP '+r.status},502,origin,req);
  const text = await r.text().catch(()=>'');
  return new Response(text || '{}',{status:r.status,headers:{'Content-Type':'application/json',...cors(origin,req)}});
}
export default { async fetch(req){
  const origin = req.headers.get('Origin') || '';
  try {
    if(!ORIGINS.has(origin)) return json({error:'origin not allowed'},403,origin||'null',req);
    if(req.method==='OPTIONS') return new Response(null,{status:204,headers:cors(origin,req)});
    if(req.method!=='POST') return json({error:'POST only'},405,origin,req);
    let body; try{body=await req.json();}catch(e){return json({error:'bad json'},400,origin,req);}
    let target; try{target=new URL(body.target);}catch(e){return json({error:'bad target'},400,origin,req);}
    if(body.zoho){ // Zoho OAuth token exchange only; form passed through, secrets never stored/logged
      if(target.protocol!=='https:'||!ZOHO_HOSTS.has(target.hostname)||target.pathname!=='/oauth/v2/token') return json({error:'zoho target must be https://accounts.zoho.<dc>/oauth/v2/token'},400,origin,req);
      const form=new URLSearchParams(body.form||{}).toString(); if(!form) return json({error:'missing form'},400,origin,req);
      return upstream(target.toString(),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:form,redirect:'follow'},origin,req); }
    const json2=/^\/json\/2\/[a-z0-9_.]+\/(search_read|read|search|search_count|fields_get)$/.test(target.pathname);
    if(target.protocol!=='https:'||target.username||target.password||(target.pathname!=='/jsonrpc'&&!json2&&!body.daftra)) return json({error:'target must be https://<odoo-host>/jsonrpc or /json/2/<model>/<read-method>'},400,origin,req);
    if(body.daftra){ // Daftra read-only: GET only, daftra host only, key in header only
      if(!/\.daftra\.com$/.test(target.hostname)||!/^\/(api2|v2)\//.test(target.pathname)) return json({error:'daftra target must be https://<sub>.daftra.com/api2/...'},400,origin,req);
      const key=String(body.apikey||''); if(!key) return json({error:'missing apikey'},400,origin,req);
      return upstream(target.toString(),{method:'GET',headers:{apikey:key,Accept:'application/json'},redirect:'manual'},origin,req);
    }
    if(json2){ const h=body.headers||{}; const auth=String(h.Authorization||h.authorization||''); const db=String(h['X-Odoo-Database']||'');
      if(!/^bearer\s+\S+$/i.test(auth)) return json({error:'JSON-2 needs Authorization: bearer <RPC-scope API key>'},400,origin,req);
      return upstream(target.toString(),{method:'POST',headers:{'Content-Type':'application/json',Authorization:auth,...(db?{'X-Odoo-Database':db}:{})},body:JSON.stringify(body.payload||{}),redirect:'manual'},origin,req); }
    const p=body.payload&&body.payload.params;
    if(!p||!Array.isArray(p.args)) return json({error:'bad payload'},400,origin,req);
    const okAuth=p.service==='common'&&p.method==='authenticate';
    const okRead=p.service==='object'&&p.method==='execute_kw'&&READ_METHODS.has(p.args[4]);
    if(!okAuth&&!okRead) return json({error:'read-only proxy: method not allowed'},403,origin,req);
    return upstream(target.toString(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body.payload),redirect:'manual'},origin,req);
  } catch(e){
    return json({error:'proxy error: '+(e && e.message || e)},502,ORIGINS.has(origin)?origin:'null',req);
  }
}};
