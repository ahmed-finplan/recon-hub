/* demo-guard.js — limited-permission share/demo mode (z88, z90 removals).
   Active only when auth.js set window.__RH_DEMO (link ?demo=1&pages=...).
   Owner chooses allowed pages in Settings; the share link carries them.
   Demo never sees settings/connection/AI keys/upload/export or real data:
   auth.js swaps storage for in-memory and blocks IndexedDB before app load,
   and this guard filters the menu, blocks navigation to other pages,
   hides the data bar / file inputs, and seeds demo data only. */
(function () {
  'use strict';
  /* z90: Audit notes/reports (notes), financial analysis (guide2) and
     feasibility studies (feas/fs) removed from demo entirely — not in
     SHAREABLE, so old links carrying them are stripped by parsePages and
     the Settings checkboxes no longer offer them. */
  var SHAREABLE = ['home','acct:tb','acs','pinc','pins','pincc','projd','coll','pindb','pinct','sales','recon','guide','act','conn'];
  var DEFAULT_PAGES = ['home','conn','acct:tb','pincc','projd','pindb','guide'];
  var LABELS = {home:'🏠 الرئيسية','acct:tb':'⚖️ ميزان المراجعة',acs:'🏦 كشف الحساب',pinc:'⭐ كشف حساب العميل',pins:'⭐ كشف حساب المورد',pincc:'⭐ مراكز التكلفة',projd:'📈 ربحية المشروع / العميل',coll:'💰 التحصيل والمستخلصات',pindb:'📊 لوحة التحكم',pinct:'📑 العقود',sales:'📈 تحليل المبيعات',recon:'🏦 مطابقة الحسابات',guide:'📖 دليل المستخدم',act:'🧊 ميزانية مصغرة لنشاط',conn:'☁ ربط الشركة بـAPI'};
  function parsePages(param) {
    var list = String(param || '').split(',').map(function (s) { return s.trim(); })
      .filter(function (s) { return SHAREABLE.indexOf(s) >= 0; });
    if (list.indexOf('home') < 0) list.unshift('home');
    return list.length > 1 ? list : DEFAULT_PAGES.slice();
  }
  function tabOf(key) { return String(key).split(':')[0]; }
  function allowedTab(pages, tab) {
    return pages.some(function (p) { return tabOf(p) === tab; });
  }
  var api = { SHAREABLE: SHAREABLE, DEFAULT_PAGES: DEFAULT_PAGES, LABELS: LABELS, parsePages: parsePages, allowedTab: allowedTab };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  window.RH_DEMO = api;
  if (!window.__RH_DEMO) return; /* owner mode: only expose lists for Settings */
  var pages = parsePages(window.__RH_DEMO.pages);
  window.__RH_DEMO.allowed = pages;

  /* 1) menu: only allowed pages */
  if (window.EXT && EXT.menu) {
    EXT.menu = EXT.menu.filter(function (m) { return m[0] === '#' || pages.indexOf(m[0]) >= 0; });
    /* drop empty groups */
    EXT.menu = EXT.menu.filter(function (m, i, a) { return m[0] !== '#' || (a[i + 1] && a[i + 1][0] !== '#'); });
  }
  /* 2) navigation guard: force allowed tab on every render */
  var S = window.__H && __H.S;
  if (S && !allowedTab(pages, S.tab)) S.tab = 'home';
  if (window.__ACCT && pages.indexOf('acct:' + window.__ACCT.sub) < 0) window.__ACCT.sub = 'tb';
  var origRender = window.__render;
  if (origRender) window.__render = function () {
    if (S && !allowedTab(pages, S.tab)) S.tab = 'home';
    if (window.__ACCT && pages.indexOf('acct:' + window.__ACCT.sub) < 0) window.__ACCT.sub = 'tb';
    origRender(); strip();
  };
  /* 3) strip/hide anything outside the permission set */
  var css = document.createElement('style');
  css.textContent = '#databar{display:none!important}'
    + 'input[type=file]{display:none!important}'
    + '#hm-up,#hm-api{display:none!important}';
  document.head.appendChild(css);
  function strip() {
    document.querySelectorAll('[data-sub]').forEach(function (b) { if (pages.indexOf('acct:' + b.dataset.sub) < 0) b.remove(); });
    document.querySelectorAll('#tabs button').forEach(function (b) {
      if (pages.indexOf(b.dataset.t) < 0) b.remove();
    });
    document.querySelectorAll('[data-top],[data-pin],[data-mt],[data-go]').forEach(function (b) {
      var k = b.dataset.top || b.dataset.pin || b.dataset.mt || b.dataset.go;
      if (pages.indexOf(k) < 0) b.remove();
    });
    /* home report cards carry only an index (data-hb): keep projd(10)/tb(15) cards only when allowed */
    document.querySelectorAll('[data-hb]').forEach(function (b) {
      var keep = (b.dataset.hb === '10' && pages.indexOf('projd') >= 0) || (b.dataset.hb === '15' && pages.indexOf('acct:tb') >= 0);
      if (!keep) b.remove();
    });
    /* belt-and-braces: any clickable naming a removed report goes */
    document.querySelectorAll('button,a').forEach(function (b) {
      if (/Audit|دراسة جدوى|دراسات الجدوى|التحليل المالي|المركز المالي وقائمة الدخل|الميزانية وقائمة الدخل|feasibility|financial analysis/i.test(b.textContent || '')) b.remove();
    });
    var bar = document.getElementById('databar'); if (bar) bar.remove();
    document.querySelectorAll('a[href*="github.com"],a[href*="github.io/recon-hub"]').forEach(function (a) { a.remove(); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-t],[data-top],[data-pin],[data-mt],[data-go],[data-hb]');
    if (!b) return;
    var k = b.dataset.t || b.dataset.top || b.dataset.pin || b.dataset.mt || b.dataset.go;
    if (k && pages.indexOf(k) < 0 && !allowedTab(pages, tabOf(k))) {
      e.preventDefault(); e.stopPropagation();
    }
  }, true);
  new MutationObserver(strip).observe(document.body, { childList: true, subtree: true });
  /* demo banner */
  var banner = document.createElement('div');
  banner.textContent = '👀 عرض بصلاحيات محدودة — الصفحات المسموحة من المالك فقط';
  banner.style.cssText = 'background:#fef3c7;color:#92400e;text-align:center;padding:6px;font-weight:700;font-size:13px';
  var hdr = document.querySelector('header');
  if (hdr && hdr.parentNode) hdr.parentNode.insertBefore(banner, hdr.nextSibling);

  /* code-view deterrents (honest limit: static GitHub Pages files are
     public/downloadable; these only stop casual viewing. Real code
     secrecy needs private hosting + server auth — see Settings). */
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('keydown', function (e) {
    var k = String(e.key || '').toLowerCase();
    if (k === 'f12' || ((e.ctrlKey || e.metaKey) && (k === 'u' || (e.shiftKey && (k === 'i' || k === 'j' || k === 'c'))))) {
      e.preventDefault(); e.stopPropagation();
    }
  }, true);
  strip(); if (window.__render) window.__render();

  /* 4) seed demo data only (chart + journals, demo company) */
  var CHART = 'Account Code,Parent Code,Level,Account Name (Arabic),Type / Nature,Leaf (Postable)\n'
    + '1,,1,الأصول,asset,No\n11,1,2,أصول متداولة,asset,No\n1101,11,3,الصندوق,asset,Yes\n1103,11,3,بنك تجريبي,asset,Yes\n1201,11,3,عملاء,asset,Yes\n1301,11,3,مخزون,asset,Yes\n1401,11,3,ضريبة مدخلات,asset,Yes\n15,1,2,أصول ثابتة,asset,No\n1501,15,3,معدات,asset,Yes\n'
    + '2,,1,الخصوم,liability,No\n2101,2,2,موردون,liability,Yes\n2102,2,2,ضريبة مخرجات,liability,Yes\n2201,2,2,قرض قصير الأجل,liability,Yes\n'
    + '3,,1,حقوق الملكية,equity,No\n3101,3,2,رأس المال,equity,Yes\n'
    + '4,,1,الإيرادات,revenue,No\n4101,4,2,إيرادات مشاريع,revenue,Yes\n'
    + '5,,1,المصروفات,expense,No\n5101,5,2,تكلفة مشاريع,expense,Yes\n5201,5,2,رواتب,expense,Yes\n5202,5,2,إيجارات,expense,Yes\n5203,5,2,مصروفات إدارية,expense,Yes\n';
  var J = 'Date,Journal No.,Description,Account Code,Account Name,Debit,Credit,Cost Center\n'
    + '2026-01-01,J001,رأس مال تجريبي,1103,بنك تجريبي,180000,,General\n2026-01-01,J001,رأس مال تجريبي,1101,الصندوق,20000,,General\n2026-01-01,J001,رأس مال تجريبي,3101,رأس المال,,200000,General\n'
    + '2026-01-10,J002,شراء مواد مشروع أ,1301,مخزون,40000,,مشروع أ\n2026-01-10,J002,شراء مواد مشروع أ,1401,ضريبة مدخلات,6000,,مشروع أ\n2026-01-10,J002,شراء مواد مشروع أ,2101,موردون,,46000,مشروع أ\n'
    + '2026-02-01,J003,مستخلص مشروع أ,1201,عملاء,172500,,مشروع أ\n2026-02-01,J003,مستخلص مشروع أ,4101,إيرادات مشاريع,,150000,مشروع أ\n2026-02-01,J003,مستخلص مشروع أ,2102,ضريبة مخرجات,,22500,مشروع أ\n'
    + '2026-02-05,J004,تكلفة مشروع أ,5101,تكلفة مشاريع,90000,,مشروع أ\n2026-02-05,J004,تكلفة مشروع أ,1301,مخزون,,90000,مشروع أ\n'
    + '2026-03-01,J005,مستخلص مشروع ب,1201,عملاء,115000,,مشروع ب\n2026-03-01,J005,مستخلص مشروع ب,4101,إيرادات مشاريع,,100000,مشروع ب\n2026-03-01,J005,مستخلص مشروع ب,2102,ضريبة مخرجات,,15000,مشروع ب\n'
    + '2026-03-05,J006,تكلفة مشروع ب,5101,تكلفة مشاريع,60000,,مشروع ب\n2026-03-05,J006,تكلفة مشروع ب,2101,موردون,,60000,مشروع ب\n'
    + '2026-03-31,J007,رواتب,5201,رواتب,30000,,Admin\n2026-03-31,J007,رواتب,1103,بنك تجريبي,,30000,Admin\n'
    + '2026-03-31,J008,إيجار,5202,إيجارات,12000,,Admin\n2026-03-31,J008,إيجار,1101,الصندوق,,12000,Admin\n'
    + '2026-04-10,J009,تحصيل عميل,1103,بنك تجريبي,100000,,مشروع أ\n2026-04-10,J009,تحصيل عميل,1201,عملاء,,100000,مشروع أ\n'
    + '2026-04-15,J010,سداد مورد,2101,موردون,46000,,مشروع أ\n2026-04-15,J010,سداد مورد,1103,بنك تجريبي,,46000,مشروع أ\n'
    + '2026-05-01,J011,معدات,1501,معدات,50000,,General\n2026-05-01,J011,معدات,1103,بنك تجريبي,,50000,General\n'
    + '2026-05-31,J012,مصروفات إدارية,5203,مصروفات إدارية,8000,,Admin\n2026-05-31,J012,مصروفات إدارية,1101,الصندوق,,8000,Admin\n';
  try {
    if (S && (!S.ds || !S.ds.length) && window.__H && __H.loadFiles && typeof File !== 'undefined') {
      __H.loadFiles([new File(['\ufeff' + CHART], 'demo-chart.csv', { type: 'text/csv' }),
                     new File(['\ufeff' + J], 'demo-journals.csv', { type: 'text/csv' })]);
    }
  } catch (e) {}
})();
