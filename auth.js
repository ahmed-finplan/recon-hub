/* Recon Hub login gate — username/password created by the owner on first run.
   Honest scope: this is an access deterrent on a static GitHub Pages site.
   The site files are public/downloadable; real code secrecy needs private
   hosting with server-side auth (see PRIVACY-LOCK.md). The password itself
   is never stored or sent anywhere: only a salted PBKDF2 hash stays in this
   browser's localStorage, per device. */
(function () {
  'use strict';
  var CRED_KEY = 'rh_auth_v1', SESS_KEY = 'rh_auth_session_v1', ITER = 150000;
  var CACHE = '20270102z151';
  /* Only XLSX is needed to restore data; pdf/pptx load lazily on first use
     (or idle preload) instead of blocking every refresh. */
  var CDN = [
    ['https://cdn.jsdelivr.net/npm/@e965/xlsx@0.20.3/dist/xlsx.full.min.js', 'sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT']
  ];
  var LAZY = {
    pdf: ['https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js', 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e', 'pdfjsLib'],
    pptx: ['https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js', 'sha384-Cck14aA9cifjYolcnjebXRfWGkz5ltHMBiG4px/j8GS+xQcb7OhNQWZYyWjQ+UwQ', 'PptxGenJS']
  };
  var lazyP = {};
  function loadLib(name) {
    var L = LAZY[name]; if (!L) return Promise.reject(new Error(name));
    if (window[L[2]]) return Promise.resolve(window[L[2]]);
    if (!lazyP[name]) lazyP[name] = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = L[0]; s.integrity = L[1]; s.crossOrigin = 'anonymous';
      s.onload = function () { ok(window[L[2]]); };
      s.onerror = function () { lazyP[name] = null; no(new Error(name + ' library failed to load')); };
      document.body.appendChild(s);
    });
    return lazyP[name];
  }
  var APP = ['i18n.js','core.js','demo.js','acct.js','chart-map.js','pq.js','acct-ui.js','merge-ui.js','autolink-ui.js','loan-ui.js','feas-ui.js','guides.js','api-providers.js','connect-ui.js','pbi-ui.js','stmt-ui.js','home-ui.js','contracts-ui.js','settings-ui.js','sales-ui.js','coll-ui.js','exp-ui.js','audit-ui.js','gsearch-ui.js','ai-ui.js','ir-ui.js','fs-module.js','inventory-ui.js','cashflow-ui.js','migrate-ent.js','migrate-ui.js','daftra-currency.js','dfpush-ui.js','empl-ui.js','import-ui.js','guide-ui.js','fa-guide-ui.js','learn-ui.js','valuation-ui.js','ccc-ui.js','recurring-ui.js','duckchart-ui.js','invaudit-ui.js','automation-ui.js','verify-ui.js','nav-ui.js','z129-ui.js','payroll-ui.js','hr-ui.js','z149-ui.js','z150-a.js','z150-b.js','z150-c.js','z150-d.js','z150-e.js','z150-f.js','z150-ui.js','z151-ui.js','app.js','menu.js','shared-ui.js','demo-guard.js'];

  function subtle() { var c = (typeof crypto !== 'undefined') ? crypto : null; return c && c.subtle ? c.subtle : null; }
  function b64(buf) { var s = '', b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return (typeof btoa !== 'undefined' ? btoa(s) : Buffer.from(s, 'binary').toString('base64')); }
  function unb64(s) { var bin = (typeof atob !== 'undefined' ? atob(s) : Buffer.from(s, 'base64').toString('binary')); var b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
  function randSalt() { var b = new Uint8Array(16); crypto.getRandomValues(b); return b64(b.buffer); }
  function hashPw(password, saltB64, iter) {
    var enc = new TextEncoder();
    return subtle().importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return subtle().deriveBits({ name: 'PBKDF2', salt: unb64(saltB64), iterations: iter || ITER, hash: 'SHA-256' }, k, 256);
    }).then(b64);
  }
  function makeCred(user, password) {
    var salt = randSalt();
    return hashPw(password, salt, ITER).then(function (h) {
      return { v: 1, user: String(user).trim(), salt: salt, hash: h, iter: ITER, algo: 'PBKDF2-SHA256', created: new Date().toISOString() };
    });
  }
  function verifyCred(cred, user, password) {
    if (!cred || String(user).trim() !== cred.user) return Promise.resolve(false);
    return hashPw(password, cred.salt, cred.iter).then(function (h) {
      var a = unb64(h), b = unb64(cred.hash); if (a.length !== b.length) return false;
      var d = 0; for (var i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0;
    });
  }
  var api = { makeCred: makeCred, verifyCred: verifyCred, hashPw: hashPw, CRED_KEY: CRED_KEY, SESS_KEY: SESS_KEY };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  window.RH_AUTH = api; window.__RHLIB = loadLib;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) { localStorage.removeItem(k); return true; } localStorage.setItem(k, v); return localStorage.getItem(k) === v; } catch (e) { return false; } }
  function cookieGet(k) { try { var m = document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : null; } catch (e) { return null; } }
  function cookieSet(k, v) { try { document.cookie = k + '=' + (v == null ? '' : encodeURIComponent(v)) + '; path=/; max-age=' + (v == null ? 0 : 31536000) + '; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); return v == null || cookieGet(k) === v; } catch (e) { return false; } }
  function storageOk() { var t = 'rh_storage_test'; var ok = lsSet(t, '1'); lsSet(t, null); return ok; }
  function saveCred(c) { var v = JSON.stringify(c); var a = lsSet(CRED_KEY, v); var b = cookieSet(CRED_KEY, v); return a || b; }
  function clearCred() { lsSet(CRED_KEY, null); cookieSet(CRED_KEY, null); }
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} }
  function langAr() { try { return (localStorage.getItem('lang') || 'ar') === 'ar'; } catch (e) { return true; } }
  function TT(ar, en) { return langAr() ? ar : en; }
  function cred() { try { var v = lsGet(CRED_KEY); if (!v) { v = cookieGet(CRED_KEY); if (v) lsSet(CRED_KEY, v); } var c = JSON.parse(v || 'null'); return (c && c.user && c.hash && c.salt) ? c : null; } catch (e) { return null; } }
  function unlocked() { var c = cred(); return !!(c && ssGet(SESS_KEY) === c.user); }
  /* z88 limited demo/share link: ?demo=1&pages=home,acct:cls,...
     Fixed demo login (hash only here); owner picks allowed pages in
     Settings and the link carries them. Demo storage is in-memory and
     IndexedDB is blocked, so real data/settings/keys are unreachable. */
  var DEMO_CRED = { user: 'AhmedElmoghazy', salt: '75iOdnMLtl5p77mpElUqkQ==', hash: 'vlZJ8FhI6foV33hcWu/Z8+WvXmWsxby26FL2hY616XM=', iter: ITER };
  var DEMO_Q = null;
  try { var _q = new URLSearchParams(location.search); if (_q.get('demo') === '1') DEMO_Q = { pages: _q.get('pages') || '' }; } catch (e) {}
  function demoUnlocked() { return !!(DEMO_Q && ssGet(SESS_KEY) === 'demo'); }
  function isolateDemoStorage() {
    function mem() { var m = {}; return { getItem: function (k) { return k in m ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; },
      clear: function () { m = {}; }, key: function (i) { return Object.keys(m)[i] || null; },
      get length() { return Object.keys(m).length; } }; }
    try { Object.defineProperty(window, 'localStorage', { value: mem(), configurable: true }); } catch (e) {}
    try { Object.defineProperty(window, 'sessionStorage', { value: mem(), configurable: true }); } catch (e) {}
    try { Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); } catch (e) {}
    window.__RH_DEMO = DEMO_Q;
  }


  /* z58 root-cache self-heal: GitHub Pages/browser may serve a stale index/auth
     at the root URL while index.html?v=... is fresh. Fetch index no-store, and if
     it references a newer CACHE, reload once with that version in the URL. */
  (function () { try {
    if (sessionStorage.getItem('rh_ver_check') === CACHE) return;
    fetch('index.html?cb=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (t) {
      var m = /auth\.js\?v=([0-9a-z]+)/i.exec(t); if (!m) return;
      sessionStorage.setItem('rh_ver_check', CACHE);
      if (m[1] !== CACHE && sessionStorage.getItem('rh_ver_reload') !== m[1]) {
        sessionStorage.setItem('rh_ver_reload', m[1]);
        location.replace(location.pathname + '?v=' + m[1]);
      }
    }).catch(function () {});
  } catch (e) {} })();
  var loaded = false;
  function loadApp() {
    if (loaded) return; loaded = true;
    var gate = document.getElementById('rh-auth-gate'); if (gate) gate.remove();
    document.body.classList.remove('rh-locked');
    var seq = CDN.map(function (x) { return { src: x[0], integrity: x[1] }; })
      .concat(APP.map(function (f) { return { src: f + '?v=' + CACHE }; }));
    /* Download all scripts in parallel; async=false preserves the exact
       execution order, so dependencies still initialise as before. The old
       one-by-one chain paid a network round-trip per file on every refresh. */
    var left = seq.length;
    function done() {
      if (--left > 0) return;
      /* scripts loaded after unlock missed the real page events; replay them */
      try { document.dispatchEvent(new Event('DOMContentLoaded')); } catch (e) {}
      try { window.dispatchEvent(new Event('load')); } catch (e) {}
      addLockButtons(); watchSettings();
      /* pdf/pptx load on first use only (loadLib): idle-preloading ~2MB
         competed with data restore and made the tool feel slow. */
    }
    seq.forEach(function (x) {
      var s = document.createElement('script'); s.src = x.src; s.async = false;
      if (x.integrity) { s.integrity = x.integrity; s.crossOrigin = 'anonymous'; }
      s.onload = done; s.onerror = done;
      document.body.appendChild(s);
    });
  }
  function lock() { ssSet(SESS_KEY, null); location.reload(); }
  api.lock = lock;

  function addLockButtons() {
    if (document.getElementById('rh-lock-btn')) return;
    var h = document.querySelector('header'); if (!h) return;
    var b = document.createElement('button'); b.id = 'rh-lock-btn'; b.type = 'button';
    b.textContent = TT('🔒 قفل / خروج', '🔒 Lock / sign out'); b.title = TT('قفل الأداة وتسجيل الخروج من هذا المتصفح', 'Lock the tool and sign out of this browser');
    b.style.cssText = 'margin:6px;padding:6px 14px;border-radius:8px;border:1px solid #d4a72c;background:#14285a;color:#fff;cursor:pointer;font:inherit';
    b.onclick = lock; h.appendChild(b);
    var idle = setTimeout(lock, 30 * 60 * 1000);
    ['click', 'keydown', 'touchstart'].forEach(function (ev) {
      document.addEventListener(ev, function () { clearTimeout(idle); idle = setTimeout(lock, 30 * 60 * 1000); }, { passive: true });
    });
  }

  function privacyTxt() { return TT('تنبيه صريح: الأداة مستضافة على GitHub Pages، وملفات أي موقع ثابت عامة وقابلة للتنزيل مهما كان القفل. قفل الدخول ده بيمنع فتح الأداة وبيانات هذا المتصفح من غير اسم المستخدم وكلمة السر، لكنه مش إخفاء للكود. إخفاء الكود فعليًا يحتاج استضافة خاصة بتحقق من جهة الخادم (Cloudflare Access أو خادم خاص)، وخطوات النقل موجودة في الإعدادات بعد الدخول.', 'Explicit notice: this tool is hosted on GitHub Pages, and static site files are public and downloadable whatever the lock. This login lock prevents opening the tool and this browser data without the username and password, but it does not hide the code. Truly hiding code needs private hosting with server-side authentication (Cloudflare Access or a private server); migration steps are in Settings after sign-in.'); }
  function gate() {
    document.body.classList.add('rh-locked');
    var st = document.createElement('style');
    st.textContent = 'body.rh-locked header,body.rh-locked main,body.rh-locked #toast{display:none!important}'
      + '#rh-auth-gate{position:fixed;inset:0;background:#0e1d42;color:#fff;display:flex;align-items:center;justify-content:center;z-index:99999;font-family:inherit;padding:16px;box-sizing:border-box}'
      + '#rh-auth-gate .card{background:#fff;color:#14285a;border-radius:14px;padding:24px;max-width:430px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.4)}'
      + '#rh-auth-gate h2{margin:0 0 6px}#rh-auth-gate label{display:block;margin:12px 0 4px;font-weight:600}'
      + '#rh-auth-gate input{width:100%;padding:10px;border:1px solid #b9c2d6;border-radius:8px;box-sizing:border-box;font:inherit}'
      + '#rh-auth-gate button.go{width:100%;margin-top:16px;padding:12px;border:0;border-radius:8px;background:#14285a;color:#fff;font:inherit;font-weight:700;cursor:pointer}'
      + '#rh-auth-gate .err{color:#b00020;min-height:1.4em;margin-top:8px}#rh-auth-gate .note{font-size:.85em;line-height:1.8;color:#445;margin-top:14px}'
      + '#rh-auth-gate a{color:#14285a}';
    document.head.appendChild(st);
    var first = !cred() && !DEMO_Q;
    var d = document.createElement('div'); d.id = 'rh-auth-gate';
    d.innerHTML = '<div class="card" role="dialog" aria-modal="true" aria-label="' + TT('تسجيل الدخول', 'Sign in') + '">'
      + '<h2>🔐 ' + TT('النخبة — مطابقة وتحليل', 'Elite — Reconcile and Analyze') + '</h2>'
      + '<div>' + (first
        ? TT('أول مرة على هذا المتصفح: أنشئ اسم مستخدم وكلمة سر خاصة بك. هتتخزن بصمة مشفرة منها في هذا المتصفح فقط، ومش هتتبعت لأي مكان. كل جهاز أو متصفح جديد هيطلب إنشاءها من جديد.', 'First time in this browser: create your own username and password. Only a hashed fingerprint is stored in this browser; it is sent nowhere. Each new device or browser asks you to create it again.')
        : DEMO_Q ? TT('سجّل الدخول باسم المستخدم وكلمة السر اللي وصلتك.', 'Sign in with the username and password you received.') : TT('سجّل الدخول باسم المستخدم وكلمة السر اللي أنشأتها على هذا المتصفح.', 'Sign in with the username and password you created in this browser.')) + '</div>'
      + '<label for="rh-auth-user">' + TT('اسم المستخدم', 'Username') + '</label><input id="rh-auth-user" autocomplete="username" dir="auto">'
      + '<label for="rh-auth-pass">' + TT('كلمة السر', 'Password') + '</label><input id="rh-auth-pass" type="password" autocomplete="' + (first ? 'new-password' : 'current-password') + '">'
      + (first ? '<label for="rh-auth-pass2">' + TT('تأكيد كلمة السر', 'Confirm password') + '</label><input id="rh-auth-pass2" type="password" autocomplete="new-password">' : '')
      + '<button type="button" class="go" id="rh-auth-go">' + (first ? TT('إنشاء القفل والدخول', 'Create lock and sign in') : TT('دخول', 'Sign in')) + '</button>'
      + '<div class="err" id="rh-auth-err" role="alert"></div>'
      + (first ? '' : '<div class="note"><a href="#" id="rh-auth-reset">' + TT('نسيت كلمة السر؟ إعادة تعيين قفل هذا المتصفح', 'Forgot password? Reset this browser lock') + '</a> ' + TT('(البيانات المحمّلة مش هتتمسح، لكن أي حد معاه الجهاز يقدر يعمل كده، فخلي قفل الجهاز نفسه قوي).', '(Loaded data is not deleted, but anyone with the device can do this, so keep the device lock itself strong).') + '</div>')
      + (storageOk() ? '' : '<div class="err">' + TT('⚠ المتصفح ده حاجب التخزين أو فاتح في وضع خاص/داخل تطبيق، فالقفل مش هيتخزن وهيطلب إنشاء كل مرة. افتح الرابط في متصفح الموبايل نفسه (Chrome) مش من جوه تطبيق، واقفل الوضع الخاص.', '⚠ This browser blocks storage or is private/in-app, so the lock cannot be saved and will ask to create it every time. Open the link in the phone browser itself (Chrome), not inside an app, and turn off private mode.') + '</div>')
      + '<div class="note">' + privacyTxt() + '</div></div>';
    document.body.appendChild(d);
    var user = d.querySelector('#rh-auth-user'), pass = d.querySelector('#rh-auth-pass'),
        pass2 = d.querySelector('#rh-auth-pass2'), err = d.querySelector('#rh-auth-err');
    function submit() {
      err.textContent = '';
      if (!subtle()) { err.textContent = TT('المتصفح ده مش بيدعم التشفير المطلوب (لازم اتصال HTTPS).', 'This browser does not support the required encryption (HTTPS needed).'); return; }
      if (first) {
        if (!user.value.trim()) { err.textContent = TT('اكتب اسم مستخدم.', 'Enter a username.'); return; }
        if (pass.value.length < 8) { err.textContent = TT('كلمة السر لازم تكون 8 حروف أو أكتر.', 'Password must be at least 8 characters.'); return; }
        if (pass.value !== pass2.value) { err.textContent = TT('كلمتا السر مش متطابقتين.', 'Passwords do not match.'); return; }
        makeCred(user.value, pass.value).then(function (c) {
          if (!saveCred(c) || !cred()) { err.textContent = TT('⚠ مقدرناش نحفظ القفل: المتصفح حاجب التخزين. افتح الرابط في Chrome نفسه مش من جوه تطبيق، واقفل الوضع الخاص، وحاول تاني.', '⚠ Could not save the lock: this browser blocks storage. Open the link in Chrome itself, not inside an app, turn off private mode, and retry.'); return; }
          ssSet(SESS_KEY, c.user); loadApp();
        });
      } else if (DEMO_Q) {
        verifyCred(DEMO_CRED, user.value, pass.value).then(function (ok) {
          if (ok) { ssSet(SESS_KEY, 'demo'); isolateDemoStorage(); loadApp(); }
          else { err.textContent = TT('اسم المستخدم أو كلمة السر غلط.', 'Wrong username or password.'); pass.value = ''; pass.focus(); }
        });
      } else {
        verifyCred(cred(), user.value, pass.value).then(function (ok) {
          if (ok) { ssSet(SESS_KEY, cred().user); loadApp(); }
          else { err.textContent = TT('اسم المستخدم أو كلمة السر غلط.', 'Wrong username or password.'); pass.value = ''; pass.focus(); }
        });
      }
    }
    d.querySelector('#rh-auth-go').onclick = submit;
    d.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    var reset = d.querySelector('#rh-auth-reset');
    if (reset) reset.onclick = function (e) {
      e.preventDefault();
      if (confirm(TT('إعادة تعيين قفل هذا المتصفح؟ هتنشئ اسم مستخدم وكلمة سر جداد. البيانات المحمّلة والإعدادات مش هتتمسح.', 'Reset this browser lock? You will create a new username and password. Loaded data and settings are not deleted.'))) {
        clearCred(); ssSet(SESS_KEY, null); location.reload();
      }
    };
    user.focus();
  }

  /* Settings card: change username/password + privacy/migration plan */
  function settingsCard() {
    var oldCard = document.getElementById('rh-auth-settings'); if (oldCard && oldCard.dataset.lang === (langAr() ? 'ar' : 'en')) return; if (oldCard) oldCard.remove();
    var host = document.querySelector('main'); if (!host || !/الإعدادات|Settings/.test(host.textContent.slice(0, 4000))) return;
    var c = cred(); if (!c) return;
    var card = document.createElement('section'); card.id = 'rh-auth-settings';
    card.dataset.lang = langAr() ? 'ar' : 'en'; card.style.cssText = 'background:#fff;border:1px solid #d7deee;border-radius:12px;padding:16px;margin:14px 0;line-height:1.9;color:#14285a';
    card.innerHTML = '<h3 style="margin:0 0 8px">🔐 ' + TT('قفل الدخول والخصوصية', 'Login lock & privacy') + '</h3>'
      + '<div>' + TT('اسم المستخدم الحالي على هذا المتصفح: ', 'Current username in this browser: ') + '<b></b>. ' + TT('كلمة السر متخزنة كبصمة مشفرة (PBKDF2) في هذا المتصفح فقط، ومش موجودة في الكود ولا بتتبعت لأي مكان. القفل بيقفل تلقائيًا بعد 30 دقيقة بدون استخدام، وزر «قفل / خروج» فوق.', 'The password is stored only as a PBKDF2 hash in this browser, is not in the code and is sent nowhere. It auto-locks after 30 idle minutes; use Lock / sign out above.') + '</div>'
      + '<div style="display:grid;gap:8px;max-width:430px;margin-top:10px">'
      + '<input id="rh-ch-cur" type="password" placeholder="' + TT('كلمة السر الحالية', 'Current password') + '" autocomplete="current-password">'
      + '<input id="rh-ch-user" placeholder="' + TT('اسم مستخدم جديد (اختياري)', 'New username (optional)') + '" autocomplete="username">'
      + '<input id="rh-ch-pass" type="password" placeholder="' + TT('كلمة سر جديدة (8 حروف أو أكتر)', 'New password (8+ characters)') + '" autocomplete="new-password">'
      + '<button type="button" id="rh-ch-go" style="padding:10px;border:0;border-radius:8px;background:#14285a;color:#fff;font:inherit;font-weight:700;cursor:pointer">' + TT('تغيير اسم المستخدم / كلمة السر', 'Change username / password') + '</button>'
      + '<div id="rh-ch-err" style="color:#b00020"></div></div>'
      + '<h4>' + TT('الكود مش مخفي على GitHub Pages — إزاي يبقى خاص فعلًا؟', 'Code is not hidden on GitHub Pages — how to make it truly private?') + '</h4>'
      + '<div>' + privacyTxt() + '</div>'
      + '<ol style="margin:8px 0;padding-inline-start:22px">'
      + '<li><b>' + TT('Cloudflare Access (الأسهل):</b> دومين خاص + Cloudflare Pages/Workers لنفس الملفات + Access policy بإيميلك أو Google، فمحدش يوصل للملفات أصلًا من غير تسجيل دخول عند Cloudflare. الخطة المجانية تكفي عادة.', 'Cloudflare Access (easiest):</b> custom domain + Cloudflare Pages/Workers for the same files + an Access policy with your email or Google, so nobody reaches the files without signing in at Cloudflare. The free plan usually suffices.') + '</li>'
      + '<li><b>' + TT('مستودع خاص + استضافة بتحقق:</b> نقل الكود لمستودع GitHub خاص ونشره على Cloudflare Pages أو Netlify أو Vercel مع حماية وصول، وإيقاف GitHub Pages العامة.', 'Private repo + authenticated hosting:</b> move code to a private GitHub repo and publish on Cloudflare Pages, Netlify or Vercel with access protection, and stop public GitHub Pages.') + '</li>'
      + '<li><b>' + TT('خادم خاص (VPS):</b> استضافة الملفات خلف Nginx/Apache باسم مستخدم وكلمة سر من جهة الخادم أو VPN.', 'Private server (VPS):</b> host files behind Nginx/Apache with server-side username/password or VPN.') + '</li></ol>'
      + '<div>' + TT('قبل أي نقل: نسخة احتياطية كاملة، تجربة على رابط خاص، التأكد إن بيانات المتصفح والمفاتيح مش هتتنقل لوحدها (كل نطاق جديد = إعداد من جديد)، وبعدها إيقاف الرابط العام. النقل مش هيتم من غير موافقتك.', 'Before any move: full backup, trial on a private link, note browser data/keys do not move by themselves (new domain = new setup), then stop the public link. No move without your approval.') + '</div>'

      + '<h4>👀 ' + TT('رابط عرض تجريبي بصلاحيات محدودة', 'Limited demo share link') + '</h4>'
      + '<div>' + TT('اختار الصفحات المسموحة بس، وانسخ الرابط وابعه مع اسم المستخدم وكلمة السر. الزائر يشوف بيانات تجريبية فقط، ومفيش إعدادات ولا ربط ولا مفاتيح ولا رفع ملفات ولا بياناتك الحقيقية. تغيير الصفحات = رابط جديد.', 'Pick only the allowed pages, copy the link and send it with the username/password. The visitor sees demo data only — no settings, connection, keys, uploads or your real data. Changing pages means a new link.') + '</div>'
      + '<div id="rh-demo-pages" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:4px;margin:8px 0"></div>'
      + '<div style="display:grid;gap:8px;max-width:640px"><input id="rh-demo-link" readonly dir="ltr" style="text-align:left">'
      + '<div>' + TT('اسم المستخدم: ', 'Username: ') + '<b>AhmedElmoghazy</b></div>'
      + '<button type="button" id="rh-demo-copy" style="padding:10px;border:0;border-radius:8px;background:#0a7a33;color:#fff;font:inherit;font-weight:700;cursor:pointer">' + TT('نسخ رابط العرض', 'Copy demo link') + '</button></div>';
    card.querySelector('b').textContent = c.user;
    host.appendChild(card);
    (function () {
      var host2 = card.querySelector('#rh-demo-pages'); if (!host2 || !window.RH_DEMO) return;
      var saved = null; try { saved = JSON.parse(localStorage.getItem('rh_demo_pages') || 'null'); } catch (e) {}
      var cur = (saved && saved.length) ? saved : RH_DEMO.DEFAULT_PAGES;
      host2.innerHTML = RH_DEMO.SHAREABLE.map(function (p) {
        return '<label style="font-weight:400"><input type="checkbox" data-dp="' + p + '"' + (cur.indexOf(p) >= 0 ? ' checked' : '') + (p === 'home' ? ' disabled' : '') + '> ' + (RH_DEMO.LABELS[p] || p) + '</label>';
      }).join('');
      function upd() {
        var sel = ['home'].concat([].slice.call(host2.querySelectorAll('input[data-dp]:checked')).map(function (x) { return x.dataset.dp; }).filter(function (p) { return p !== 'home'; }));
        try { localStorage.setItem('rh_demo_pages', JSON.stringify(sel)); } catch (e) {}
        card.querySelector('#rh-demo-link').value = location.origin + location.pathname + '?demo=1&pages=' + sel.join(',');
      }
      host2.addEventListener('change', upd); upd();
      card.querySelector('#rh-demo-copy').onclick = function () {
        var inp = card.querySelector('#rh-demo-link'); inp.select();
        if (navigator.clipboard) navigator.clipboard.writeText(inp.value);
        this.textContent = TT('اتنسخ ✔ ابعته مع اسم المستخدم وكلمة السر', 'Copied ✔ send it with the username and password');
      };
    })();

    card.querySelector('#rh-ch-go').onclick = function () {
      var cur = card.querySelector('#rh-ch-cur').value, nu = card.querySelector('#rh-ch-user').value.trim(),
          np = card.querySelector('#rh-ch-pass').value, err = card.querySelector('#rh-ch-err');
      err.textContent = '';
      verifyCred(cred(), cred().user, cur).then(function (ok) {
        if (!ok) { err.textContent = TT('كلمة السر الحالية غلط.', 'Current password is wrong.'); return; }
        if (np && np.length < 8) { err.textContent = TT('كلمة السر الجديدة لازم تكون 8 حروف أو أكتر.', 'New password must be at least 8 characters.'); return; }
        if (!nu && !np) { err.textContent = TT('اكتب اسم مستخدم جديد أو كلمة سر جديدة.', 'Enter a new username or password.'); return; }
        makeCred(nu || cred().user, np || cur).then(function (nc) {
          if (!saveCred(nc)) { err.textContent = TT('⚠ مقدرناش نحفظ التغيير: التخزين محجوب في المتصفح ده.', '⚠ Could not save: storage is blocked in this browser.'); return; }
          ssSet(SESS_KEY, nc.user);
          err.style.color = '#0a7a33'; err.textContent = TT('تم التغيير على هذا المتصفح ✔', 'Changed in this browser ✔');
          card.querySelector('b').textContent = nc.user;
        });
      });
    };
  }
  function watchSettings() {
    settingsCard();
    new MutationObserver(function () { settingsCard(); }).observe(document.body, { childList: true, subtree: true });
  }

  if (demoUnlocked()) { isolateDemoStorage(); loadApp(); } else if (!DEMO_Q && unlocked()) loadApp(); else gate();
})();
