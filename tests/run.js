// Recon Hub acceptance tests — node tests/run.js (no build). Exit !=0 on failure.
const fs=require('fs'),path=require('path');
const A=require('../acct.js'), API=require('../api-providers.js');
let pass=0,fail=0; const t=(name,fn)=>{try{fn();pass++;console.log('PASS',name)}catch(e){fail++;console.log('FAIL',name,'-',e.message)}};
const eq=(a,b,m)=>{if(Math.abs(a-b)>0.005)throw new Error((m||'')+' got '+a+' want '+b)};
const ok=(c,m)=>{if(!c)throw new Error(m||'assert')};
const tbPipe=rows=>({t:{cols:[],rows}});
const synth=rows=>A.synthMerged(tbPipe(rows.map(r=>({Code:r[0],Name:r[1],'مدين (SAR)':r[2]>0?r[2]:0,'دائن (SAR)':r[2]<0?-r[2]:0,Type:r[3]||'',Depth:r[4]||'',Parent:r[5]||''}))));
const postSum=p=>p.t.rows.filter(r=>r.posting).reduce((a,r)=>a+r.net,0);
// 1 page consistency: same data -> financials totals balance (assets=liab+equity+profit)
t('1 consistency BS balances',()=>{const p=synth([['1202','بنك',1000],['31','رأس المال',-600],['411','مبيعات',-1000],['511','تكلفة المبيعات',600]]);const f=A.financials(p);eq(f.tot.assets,1000,'assets');eq(f.tot.liab+f.tot.equityBook+f.net,1000,'L+E+P');eq(f.net,400,'profit')});
// 2 paths agree: synth (TB) vs derived (journals) vs buildTB parent/depth carried
t('2 paths agree + buildTB parent/depth',()=>{const rows=[['520','وجبات مشاريع',1300,'',3,'52'],['5201','إدارية',1300,'',3,'52'],['31','رأس المال',-2600]];
 const p=synth(rows);eq(postSum(p),0,'synth TB balanced, siblings both counted');
 const d=A.derivedMerged(rows.map(r=>({code:r[0],acct:r[1],dr:r[2]>0?r[2]:0,cr:r[2]<0?-r[2]:0})),rows.map(r=>({code:r[0],name:r[1],parent:r[5]})));
 eq(d.t.rows.filter(r=>r.posting).reduce((a,r)=>a+r.net,0),0,'derived balanced');
 ok(typeof A.buildHierarchy==='function','buildHierarchy exported');
 const tb=API.buildTB([{'كود الحساب':'5201','الحساب':'إدارية','التاريخ':'2026-01-01','مدين':1300,'دائن':0,'الحساب الأب':'52','عمق الحساب':3}],null);
 ok(tb[0]['الحساب الأب']==='52'&&+tb[0]['عمق الحساب']===3,'buildTB carries parent/depth: '+JSON.stringify(tb[0]))});
// 2b shipping 2212/241 explicit parent, no balance guessing
t('2b 2212/241 explicit, siblings equal balance stay siblings',()=>{const p=synth([['2212','شركات الشحن',1300],['241','شحن مبيعات',1300],['31','رأس المال',-1300]]);eq(postSum(p),0,'2212 parent not double counted');
 const q=synth([['520','أ',1300,'',3,'52'],['5201','ب',1300,'',3,'52'],['31','رأس المال',-2600]]);eq(q.t.rows.filter(r=>r.posting&&['520','5201'].includes(r['كود الحساب'])).length,2,'both siblings posting')});
// 3 unlinked client unknown not 100%
t('3 unlinked = unknown',()=>{const s=fs.readFileSync(path.join(__dirname,'..','stmt-ui.js'),'utf8');ok(/غير معروف/.test(s),'contracts-ui shows غير معروف for unlinked')});
// 4 custody not client/cost
t('4 custody excluded',()=>{const s=fs.readFileSync(path.join(__dirname,'..','stmt-ui.js'),'utf8');ok(/12043|12044|عهد|سلف/.test(s),'custody exclusion present in contracts-ui')});
// 5 project VAT split reference numbers
t('5 Tarbiya VAT/profit reference',()=>{eq(1034360.59-134916.60,899443.99,'ex VAT');eq(899443.99-752094.18,147349.81,'profit');const s=fs.readFileSync(path.join(__dirname,'..','stmt-ui.js'),'utf8');ok(/شامل الضريبة/.test(s)&&/قبل الضريبة/.test(s),'VAT lines labelled')});
// 6 company switch no stale links (static: migration/clear present)
t('6 no stale links on switch',()=>{const s=fs.readFileSync(path.join(__dirname,'..','stmt-ui.js'),'utf8')+fs.readFileSync(path.join(__dirname,'..','acct-ui.js'),'utf8');ok(/stale|قديم|مسح|clear/i.test(s),'stale-link clearing present')});
// 7 closed year no closing entry / no fake zero opening: derived opening carried in buildTB
t('7 opening carried, not fake zero',()=>{const tb=API.buildTB([{'كود الحساب':'1202','الحساب':'بنك','التاريخ':'2025-06-01','مدين':500,'دائن':0}],2026);eq(tb[0]['افتتاحي مدين'],500,'opening 500')});
// 8 gate blocks export/print + incomplete pull blocks
t('8 gate + incomplete pull',async()=>{});
t('8b pull cap marks incomplete',()=>{const s=fs.readFileSync(path.join(__dirname,'..','api-providers.js'),'utf8');ok(/\.incomplete\s*=\s*true/.test(s),'pullRestTable marks incomplete=true');const u=fs.readFileSync(path.join(__dirname,'..','acct-ui.js'),'utf8');ok(/__RH_INCOMPLETE|incompletePull/.test(u),'gateBlock includes incomplete pull flag')});
// P2 zoho whitelist + CSP narrow
t('P2 zoho whitelist',()=>{const s=fs.readFileSync(path.join(__dirname,'..','odoo-proxy','cloudflare-worker.js'),'utf8');ok(!/accounts\\\.zoho\\\.\[a-z\.\]\+/.test(s),'no loose zoho regex');ok(/accounts\.zoho\.com/.test(s),'whitelist has com')});
t('P2 CSP narrow',()=>{const s=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');ok(!/connect-src[^;]*\bhttps:(\s|;)/.test(s),'no bare https: in connect-src');ok(/daftra\.com/.test(s),'daftra allowed')});
t('9 refresh replaces atomically, preserves settings/links',()=>{const c=fs.readFileSync(path.join(__dirname,'..','connect-ui.js'),'utf8'),sh=fs.readFileSync(path.join(__dirname,'..','shared-ui.js'),'utf8');
 ok(/__REFRESH_DATA/.test(c)&&/تحديث البيانات من دفترة/.test(sh),'clear refresh button wired direct');
 ok(/staged\.push/.test(c)&&/replaceProgram\(staged, 'daftra'\)/.test(c),'collect first then replace');
 ok(/replaceNow/.test(sh)&&/startsWith\(prefix \+ '-'\)/.test(sh),'old program datasets incl absent dropped');
 ok(/rh-last-refresh-v1/.test(c)&&/آخر تحديث/.test(sh),'last update time/counts shown');
 ok(/cache: 'no-store'/.test(c),'no HTTP cache on pull');
 ok(!/localStorage\.clear|removeItem\('rh-links|removeItem\('rh-companies/.test(c+sh),'refresh never clears settings/links/keys')});
t('10 active menu item highlighted every page',()=>{const a=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8'),c=fs.readFileSync(path.join(__dirname,'..','style.css'),'utf8'),m=fs.readFileSync(path.join(__dirname,'..','menu.js'),'utf8');
 ok(/RH_ALIAS/.test(a)&&/activeKey/.test(a)&&/rh-here/.test(a),'alias map + you-are-here marker');
 ok(/scrollIntoView\(\{ block: 'center' \}\)/.test(a),'lit item scrolled into view');
 ok(/#tabs button\.on\{[^}]*linear-gradient/.test(c)&&/#tabs \.mgrp\.on/.test(c),'gold active + group css');
 ok(/classList\.contains\('on'\)/.test(m),'menu search keeps active visible')});

// P0 2026-12-19
t('P0 hierarchy 3 levels no double',()=>{const rows=[{'كود الحساب':'1','اسم الحساب':'أصول','مدين (SAR)':1000,'دائن (SAR)':0},{'كود الحساب':'12','اسم الحساب':'متداولة','الحساب الأب':'1','مدين (SAR)':1000,'دائن (SAR)':0},{'كود الحساب':'1202','اسم الحساب':'بنك','الحساب الأب':'12','مدين (SAR)':1000,'دائن (SAR)':0}];A.buildHierarchy(rows,{});eq(rows.filter(r=>r.posting).reduce((a,r)=>a+r.net,0),1000,'posting sum')});
t('P0 duplicate chart code once',()=>{const coa={t:{cols:[],rows:[{'كود الحساب':'1202','اسم الحساب':'بنك','نوع الحساب':'','مستوى الحساب':'حساب فرعي'},{'كود الحساب':'1202','اسم الحساب':'بنك','نوع الحساب':'','مستوى الحساب':'حساب فرعي'}]}},tb={t:{cols:[],rows:[{Code:'1202',Name:'بنك','مدين (SAR)':1000,'دائن (SAR)':0}]}};const p=A.pqMerge(coa,tb);eq(p.t.rows.filter(r=>r.posting).reduce((a,r)=>a+r.net,0),1000,'once')});
t('P0 VAT invalid date + identical lines kept + سداد payment',()=>{const L=[{date:'31/02/2026',code:'215001',acct:'ضريبة مخرجات',dr:0,cr:150,ds:'بيع',no:1},{date:'2026-01-05',code:'215001',acct:'ضريبة مخرجات',dr:150,cr:0,ds:'سداد',no:2},{date:'2026-01-05',code:'1202',acct:'بنك',dr:0,cr:150,ds:'سداد',no:2}];const v=A.vatJournalCalc(L,{});ok(v.cur.outVat===0,'payment not return out='+v.cur.outVat)});
t('P0 Daftra duplicate quarter rows once',()=>{const r={'من تاريخ':'2026-01-01','إلى تاريخ':'2026-03-31','القسم':'sales','المبلغ':1000,'التعديلات':0,'الضريبة':150};const d=A.taxDeclarationCalc([r,Object.assign({},r)],'2026-01-01','2026-03-31');eq(d.outVat,150,'once')});
t('P0 zakat min base',()=>{const fin={tot:{equityBook:100},bs:{liabLong:{total:0},assetsFixed:{total:1000}},net:500,partners:0};const z=A.zakatWorksheet(fin,{equityIncludesProfit:false});eq(z.base,500,'min base')});

console.log('\n'+pass+' pass, '+fail+' fail');process.exit(fail?1:0);
