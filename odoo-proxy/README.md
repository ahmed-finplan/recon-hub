# وسيط Odoo المجاني (حل CORS)

المتصفح يمنع الأداة على GitHub Pages من نداء Odoo مباشرة. الحل الآمن: وسيط صغير على حسابك أنت (مش بروكسي عام)، يمرر طلبات قراءة فقط ولا يخزن المفتاح ولا يسجله.

## Cloudflare Workers (مجاني)
1. اعمل حساب Cloudflare مجاني، ثم Workers & Pages ← Create Worker.
2. الصق كود `cloudflare-worker.js` الموجود جنب الملف ده، وانشره (Deploy).
3. انسخ رابط الـ Worker (شكله https://recon-odoo-proxy.<حسابك>.workers.dev).
4. في Recon Hub: الإعدادات ← شركة Odoo ← خانة «رابط وسيط Odoo» الصق الرابط، ثم اختبار الاتصال.
الأداة تجرب المباشر الأول، ولو فشل CORS تستخدم الوسيط تلقائيًا.

## الأمان
- الوسيط يقبل فقط أصل الأداة، وفقط هدف https://<odoo>/jsonrpc.
- قراءة فقط: authenticate و search_read/read/search/search_count/fields_get. أي كتابة (create/write/unlink) مرفوضة.
- المفتاح يمر في جسم الطلب فقط، لا تخزين ولا سجلات في كود الوسيط.
- لا تستخدم بروكسي عام مجهول مع مفتاح حقيقي.
