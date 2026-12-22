/* ============================================================
   الفلوس من أولها لآخرها — سكربت واحد يتعاد على أي بناء.
   بيمشي على المسارات الستة من الشاشة نفسها (مش من الدوال)، وبيقارن
   أرقام القيود بأرقام متوقعة. أي رقم يختلف = FAIL والصكربت بيخرج بكود 1.

     node tests/moneypaths.mjs                                  # البناء المنشور
     node tests/moneypaths.mjs --url=http://localhost:8099/      # بناء محلي
     node tests/moneypaths.mjs --tenant=mail@x.com:pass          # حساب تاني

   بيحتاج puppeteer. الحساب لازم يكون دفتره فيه صنف مخزون وخزينة فيها فلوس.
   ============================================================ */
import puppeteer from 'puppeteer';

const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=').slice(1).join('=');
const URL_ = arg('url') || 'https://tantawe.pages.dev/tantawe-erp/';
const TEN = arg('tenant') || 'qa.multi.a.1797840000@example.com:Qa!pass1797840000';
const EMAIL = TEN.split(':')[0], PASS = TEN.split(':').slice(1).join(':');
const ITEM = arg('item') || 'أسمنت 50 كجم';
const TOL = 0.011;

const R = [];
const check = (name, ok, detail) => { R.push({ name, ok: !!ok, detail }); };
const near = (a, b) => Math.abs((+a || 0) - (+b || 0)) <= TOL;

const b = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 1000 });

async function boot() {
  await p.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForFunction('typeof localEntry==="function"', { timeout: 40000 });
  await sleep(1600);
  const signed = await p.evaluate(() => { const a = document.querySelector('#app'); return !!(a && !a.classList.contains('hidden') && typeof db === 'object' && db && (db.users || []).length > 0 && sessGet()); });
  if (!signed) {
    await p.evaluate(() => { const c = [...document.querySelectorAll('button,a,.btn')].find(x => x.getBoundingClientRect().height > 0 && /الدخول/.test(x.innerText || '')); if (c) c.click(); });
    await sleep(900);
    await p.evaluate((em, pw) => { const a = document.getElementById('au_email'), b2 = document.getElementById('au_pass'); if (a) a.value = em; if (b2) b2.value = pw; }, EMAIL, PASS);
    await p.evaluate(() => { const c = [...document.querySelectorAll('button,.btn')].filter(x => x.getBoundingClientRect().height > 0 && /دخول/.test(x.innerText || '')); if (c.length) c[c.length - 1].click(); });
    await sleep(5000);
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* الصفحة بتعمل reload لوحدها لما تلاقي نسخة أحدث في السحابة، والإطار بيتغير
   تحت السكربت. أي قسم بيبدأ بتأكد إن الصفحة لسه هي، وإلا بيعيد الدخول. */
async function ensurePage() { try { await p.evaluate(() => 1); return true } catch (e) { await boot(); return false } }

/* الأرصدة من دفتر التطبيق نفسه، مش من حسابي أنا */
const snap = () => p.evaluate((item) => {
  const tb = {}; let dr = 0, cr = 0;
  ledgerFlat().forEach(l => { tb[l.acc] = +(((tb[l.acc] || 0)) + ((+l.dr || 0) - (+l.cr || 0))).toFixed(2); dr += +l.dr || 0; cr += +l.cr || 0; });
  const it = (db.items || []).find(x => x.name === item) || {};
  const acc = code => ((db.coa || []).find(a => String(a.code) === String(code)) || {}).name || '';
  return { tb, dr: +dr.toFixed(2), cr: +cr.toFixed(2), qty: +it.qty || 0, cost: +it.cost || 0,
    names: { stock: acc(1104) || 'المخزون', pay: acc(2101) || 'الموردون', ar: acc(1103) || 'العملاء', cash: acc(1101) || 'الخزينة', rev: acc(4101) || 'إيرادات المبيعات', cogs: acc(5101) || 'تكلفة المشتريات' } };
}, ITEM);
const d = (a, c, k) => +((((c.tb[k] || 0) - (a.tb[k] || 0))).toFixed(2));
const allDelta = (a, c) => { const o = {}; for (const k of new Set([...Object.keys(a.tb), ...Object.keys(c.tb)])) { const dv = +(((c.tb[k] || 0) - (a.tb[k] || 0)).toFixed(2)); if (Math.abs(dv) > 0.001) o[k] = dv; } return o; };

async function setv(id, v) {
  let h = null;
  try { h = await p.waitForSelector('#' + id, { visible: true, timeout: 5000 }) } catch (e) { h = null }
  if (!h) { await sleep(1200); try { h = await p.waitForSelector('#' + id, { visible: true, timeout: 5000 }) } catch (e) { h = null } }
  if (!h) throw new Error('field #' + id + ' never appeared');
  await h.click({ clickCount: 3 }); await p.keyboard.press('Backspace'); await h.type(String(v), { delay: 20 }); await sleep(200);
}
async function mask(id, iso) { await p.evaluate((i, v) => { const e = document.getElementById(i); if (!e) return; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); if (typeof dfMaskTyping === 'function') dfMaskTyping(e); }, id, iso); await sleep(350); }
async function openDoc(m, t) {
  await p.evaluate((mm, tt) => go(mm, tt), m, t); await sleep(600);
  for (let i = 0; i < 2; i++) {
    await p.evaluate(() => { const c = [...document.querySelectorAll('#main button,#main .btn')].filter(x => x.getBoundingClientRect().height > 0); const btn = c.find(x => (x.innerText || '').trim() === 'مستند جديد'); if (btn) btn.click(); });
    try { await p.waitForSelector('#d_partner', { visible: true, timeout: 6000 }); return; } catch (e) { await sleep(1000); }
  }
  throw new Error('the document form did not open on ' + m + '/' + t);
}
async function line(qty, price) {
  const ih = await p.$('#docLines tbody tr:first-child input.inp[list]'); await ih.click({ clickCount: 3 }); await p.keyboard.press('Backspace');
  await ih.type(ITEM, { delay: 25 }); await sleep(500); await p.keyboard.press('Tab'); await sleep(700);
  const nums = await p.$$('#docLines tbody tr:first-child input[type=number]');
  if (nums[0]) { await nums[0].click({ clickCount: 3 }); await nums[0].type(String(qty), { delay: 20 }); }
  if (nums[1]) { await nums[1].click({ clickCount: 3 }); await nums[1].type(String(price), { delay: 20 }); }
  await p.evaluate(() => { document.querySelectorAll('#docLines tbody tr:first-child input[type=checkbox]').forEach(x => { if (x.checked) x.click(); }); });
  await sleep(300);
}
async function partner(name) { const h = await p.$('#d_partner'); await h.click({ clickCount: 3 }); await p.keyboard.press('Backspace'); await h.type(name, { delay: 20 }); await sleep(300); }
const confirmDoc = async () => { await p.evaluate(() => { const c = [...document.querySelectorAll('#main button,#main .btn')].filter(x => x.getBoundingClientRect().height > 0); const btn = c.find(x => /تأكيد وترحيل/.test(x.innerText || '')); if (btn) btn.click(); }); await sleep(1400); };
const toast = () => p.evaluate(() => { const t = [...document.querySelectorAll('.toast,.toastwrap div')].filter(x => x.getBoundingClientRect().height > 0).map(x => (x.innerText || '').trim()); return t.slice(-1)[0] || ''; });
async function openRec(m, t) {
  await ensurePage();
  await p.evaluate((mm, tt) => go(mm, tt), m, t); await sleep(700);
  for (let i = 0; i < 2; i++) {
    await p.evaluate(() => { const c = [...document.querySelectorAll('#main button,#main .btn')].filter(x => x.getBoundingClientRect().height > 0); const btn = c.find(x => /إضافة/.test(x.innerText || '')); if (btn) btn.click(); });
    try { await p.waitForSelector('#rf_dt', { visible: true, timeout: 5000 }); return } catch (e) { await sleep(900) }
  }
  throw new Error('the record form did not open on ' + m + '/' + t);
}
const saveRec = async () => { await p.evaluate(() => { const c = [...document.querySelectorAll('button,.btn')].filter(x => x.getBoundingClientRect().height > 0); const btn = c.filter(x => (x.innerText || '').trim() === 'حفظ').pop(); if (btn) btn.click(); }); await sleep(2200); };

await boot();
const stamp = await p.evaluate(() => (document.querySelector('script[src*="build.js"]')?.getAttribute('src') || '').match(/2026\d{10}/)?.[0] || null);
const cust = await p.evaluate(() => ((db.customers || [])[0] || {}).name);
const vnd = await p.evaluate(() => ((db.vendors || [])[0] || {}).name);
const chan = await p.evaluate(() => ((db.channels || [])[0] || {}).name);
const N = (await snap()).names;

/* 1) شراء: 10 × 100 */
let s0 = await snap();
await openDoc('pur', 'pi'); await partner(vnd); await line(10, 100); await confirmDoc();
let s1 = await snap();
check('buy: المخزون +1,000', near(d(s0, s1, N.stock), 1000), `${d(s0, s1, N.stock)}`);
check('buy: الموردون -1,000', near(d(s0, s1, N.pay), -1000), `${d(s0, s1, N.pay)}`);
check('buy: الكمية +10', near(s1.qty - s0.qty, 10), `${s1.qty - s0.qty}`);
check('buy: الميزان متوازن', near(s1.dr, s1.cr), `${s1.dr}/${s1.cr}`);

/* 2) سداد: فاتورة 5 × 50 ثم دفع 100 */
await openDoc('pur', 'pi'); await partner(vnd); await line(5, 50); await confirmDoc();
let s2 = await snap();
const payRowsBefore = await p.evaluate(() => (db.payments || []).length);
await openRec('pur', 'pay'); await setv('rf_vnd', vnd); await setv('rf_chan', chan); await setv('rf_amt', '100'); await saveRec();
let s3 = await snap();
check('pay: الموردون +100 (مدين)', near(d(s2, s3, N.pay), 100), `${d(s2, s3, N.pay)}`);
check('pay: الخزينة -100', near(d(s2, s3, N.cash), -100), `${d(s2, s3, N.cash)}`);
check('pay: سند دفع واحد اتسجل', (await p.evaluate(() => (db.payments || []).length)) === payRowsBefore + 1, `payments ${payRowsBefore} -> ${await p.evaluate(() => (db.payments || []).length)}`);
check('pay: الميزان متوازن', near(s3.dr, s3.cr), `${s3.dr}/${s3.cr}`);

/* 3) بيع: 3 × 200 بالتكلفة اللي على الصنف ساعتها */
const unit = s3.cost;
let s4 = await snap();
await openDoc('sales', 'si'); await partner(cust); await line(3, 200); await confirmDoc();
let s5 = await snap();
const inv = await p.evaluate(() => (db.docs || []).filter(x => x.type === 'invoice').slice(-1)[0] || {});
check('sell: العملاء +600', near(d(s4, s5, N.ar), 600), `${d(s4, s5, N.ar)}`);
check('sell: الإيرادات -600', near(d(s4, s5, N.rev), -600), `${d(s4, s5, N.rev)}`);
check('sell: المخزون -3×التكلفة', near(d(s4, s5, N.stock), -3 * unit), `${d(s4, s5, N.stock)} vs ${(-3 * unit).toFixed(2)}`);
check('sell: تكلفة المبيعات +3×التكلفة', near(d(s4, s5, N.cogs), 3 * unit), `${d(s4, s5, N.cogs)} vs ${(3 * unit).toFixed(2)}`);
check('sell: الكمية -3', near(s5.qty - s4.qty, -3), `${s5.qty - s4.qty}`);

/* 4) مرتجع: التكلفة لازم تيجي من سطر الفاتورة الأصلية، مش من تكلفة الصنف
   النهارده. بنرفع تكلفة الصنف بين الفاتورة والمرتجع عشان الرقمين يختلفوا
   والفحص يقدر يفشل لو القاعدة اتكسرت. */
const costAtInvoice = unit;
await p.evaluate((it, c) => { const i = (db.items || []).find(x => x.name === it); if (i) { i.cost = c; if (typeof save === 'function') save(); } }, ITEM, +(unit + 10).toFixed(2));
await sleep(1200);
check('return: تكلفة الصنف اتغيّرت قبل المرتجع', near((await snap()).cost, unit + 10), `${(await snap()).cost} vs ${(unit + 10).toFixed(2)}`);
/* 4) مرتجع: إشعار دائن 1 × 200 على نفس الفاتورة */
await openDoc('sales', 'cn');
await p.evaluate((no) => { const sels = [...document.querySelectorAll('#main select')]; const src = sels.find(x => [...x.options].some(o => /INV-/.test(o.text))); if (src) { const i = [...src.options].findIndex(o => o.text.includes(no)); if (i >= 0) { src.selectedIndex = i; src.dispatchEvent(new Event('change', { bubbles: true })); } } }, inv.no);
await sleep(900);
await line(1, 200); await confirmDoc();
let s6 = await snap();
check('return: العملاء -200', near(d(s5, s6, N.ar), -200), `${d(s5, s6, N.ar)}`);
check('return: الإيرادات +200', near(d(s5, s6, N.rev), 200), `${d(s5, s6, N.rev)}`);
check('return: المخزون +تكلفة الفاتورة الأصلية', near(d(s5, s6, N.stock), costAtInvoice), `${d(s5, s6, N.stock)} vs ${costAtInvoice.toFixed(2)}`);
check('return: تكلفة المبيعات -تكلفة الفاتورة الأصلية', near(d(s5, s6, N.cogs), -costAtInvoice), `${d(s5, s6, N.cogs)} vs ${(-costAtInvoice).toFixed(2)}`);
/* 4b) مرتجع من غير فاتورة أصلية: لازم يترفض، مش يستخدم تكلفة النهارده */
const jBeforeNoSrc = await p.evaluate(() => (db.journals || []).length);
const docsBeforeNoSrc = await p.evaluate(() => (db.docs || []).map(d => d.no).join(','));
const draftsBeforeNoSrc = await p.evaluate(() => (db.docs || []).filter(d => d.status === 'draft').length);
await openDoc('sales', 'cn'); await partner(cust); await line(1, 200); await confirmDoc();
const noSrcMsg = await toast();
const jAfterNoSrc = await p.evaluate(() => (db.journals || []).length);
const docsAfterNoSrc = await p.evaluate(() => (db.docs || []).map(d => d.no).join(','));
const formStillOpen = await p.evaluate(() => !!(document.getElementById('d_partner') && typeof DOC !== 'undefined' && DOC && (DOC.lines || []).length));
check('return: مرتجع بلا فاتورة أصلية اترفض', /فاتورة أصلية|الفاتورة/.test(noSrcMsg) && jAfterNoSrc === jBeforeNoSrc, `«${noSrcMsg.slice(0, 70)}» journals ${jBeforeNoSrc}->${jAfterNoSrc}`);
check('return: الرفض مابيسيبش مستند في القايمة', docsAfterNoSrc === docsBeforeNoSrc, `docs ${docsBeforeNoSrc.split(',').filter(Boolean).length} -> ${docsAfterNoSrc.split(',').filter(Boolean).length}`);
const draftsAfterNoSrc = await p.evaluate(() => (db.docs || []).filter(d => d.status === 'draft').length);
check('return: الرفض مابيسيبش مسودة جديدة', draftsAfterNoSrc === draftsBeforeNoSrc, `drafts ${draftsBeforeNoSrc} -> ${draftsAfterNoSrc}`);
check('return: الفورم فضل مفتوح بالسطور', formStillOpen, `form ${formStillOpen}`);
await p.evaluate((it, c) => { const i = (db.items || []).find(x => x.name === it); if (i) { i.cost = c; if (typeof save === 'function') save(); } }, ITEM, costAtInvoice);

/* 4c) إلغاء فاتورة: القيود تتعكس بالكامل، المخزون يرجع، والمستند يفضل في السجل ملغي */
const v0 = await snap();
await openDoc('sales', 'si'); await partner(cust); await line(2, 100); await confirmDoc();
const voidInv = await p.evaluate(() => (db.docs || []).filter(d => d.type === 'invoice').slice(-1)[0] || {});
await p.evaluate(() => go('sales', 'si')); await sleep(700);
const voidClicked = await p.evaluate((no) => {
  const rows = [...document.querySelectorAll('#main tr')].filter(r => r.innerText.includes(no));
  if (!rows.length) return 'no row';
  const btn = rows[0].querySelector('button[title="إلغاء المستند"]') || [...rows[0].querySelectorAll('button')].find(x => /إلغاء/.test(x.title || ''));
  if (!btn) return 'no button';
  btn.click(); return 'clicked';
}, voidInv.no || '');
await sleep(900);
await p.evaluate(() => { const m = [...document.querySelectorAll('.modal,.dlg')].filter(x => x.getBoundingClientRect().height > 0).pop(); if (m) { const ok = [...m.querySelectorAll('button,.btn')].filter(x => /إلغاء المستند|إلغاء|نعم|تم/.test(x.innerText || '')).pop(); if (ok) ok.click(); } });
await sleep(1800);
const v1 = await snap();
const voidDocState = await p.evaluate((no) => { const d = (db.docs || []).find(x => x.no === no) || {}; return { status: d.status, present: !!d.no, voidedAt: !!d.voidedAt }; }, voidInv.no || '');
const vd = allDelta(v0, v1);
check('void: زر الإلغاء موجود في القايمة', voidClicked === 'clicked', voidClicked);
check('void: كل الحسابات رجعت زي قبل الفاتورة', Object.keys(vd).length === 0, JSON.stringify(vd));
check('void: المخزون رجع', near(v1.qty, v0.qty), `${v0.qty} -> ${v1.qty}`);
check('void: المستند فضل في السجل ملغي', voidDocState.status === 'cancelled' && voidDocState.present && voidDocState.voidedAt, JSON.stringify(voidDocState));
check('void: الميزان متوازن', near(v1.dr, v1.cr), `${v1.dr}/${v1.cr}`);

/* 4d) مستند عليه إشعار دائن مؤكد ميتلغيش */
const k0 = await snap();
await openDoc('sales', 'si'); await partner(cust); await line(1, 100); await confirmDoc();
const voidSrc = await p.evaluate(() => (db.docs || []).filter(d => d.type === 'invoice').slice(-1)[0] || {});
await openDoc('sales', 'cn');
await p.evaluate((no) => { const sels = [...document.querySelectorAll('#main select')]; const src = sels.find(x => [...x.options].some(o => /INV-/.test(o.text))); if (src) { const i = [...src.options].findIndex(o => o.text.includes(no)); if (i >= 0) { src.selectedIndex = i; src.dispatchEvent(new Event('change', { bubbles: true })); } } }, voidSrc.no);
await sleep(900);
await line(1, 100); await confirmDoc();
const k1 = await snap();
await p.evaluate(() => go('sales', 'si')); await sleep(700);
const voidTry = await p.evaluate((no) => {
  const rows = [...document.querySelectorAll('#main tr')].filter(r => r.innerText.includes(no));
  const btn = rows.length ? rows[0].querySelector('button[title="إلغاء المستند"]') : null;
  if (!btn) return 'no button';
  btn.click(); return 'clicked';
}, voidSrc.no);
await sleep(900);
const voidRefusal = await p.evaluate(() => { const m = [...document.querySelectorAll('.modal,.dlg')].filter(x => x.getBoundingClientRect().height > 0).pop(); return m ? (m.innerText || '').replace(/\s+/g, ' ') : ''; });
await p.evaluate(() => { const m = [...document.querySelectorAll('.modal,.dlg')].filter(x => x.getBoundingClientRect().height > 0).pop(); if (m) { const b = [...m.querySelectorAll('button,.btn')].find(x => /رجوع/.test(x.innerText || '')); if (b) b.click(); } });
await sleep(600);
const k2 = await snap();
const stateAfterVoidTry = await p.evaluate((no) => { const d = (db.docs || []).find(x => x.no === no) || {}; return { status: d.status, notes: (db.docs || []).filter(x => String(x.source || '') === String(d.id) && x.status === 'confirmed').length }; }, voidSrc.no);
const kd = allDelta(k1, k2);
check('void: مستند عليه إشعار مؤكد اترفض', voidTry === 'clicked' && /إشعارات مؤكدة|إشعار/.test(voidRefusal), `«${voidRefusal.slice(0, 80)}»`);
check('void: الرفض ماغيّرش أي رصيد', Object.keys(kd).length === 0, JSON.stringify(kd));
check('void: المستند والإشعار فضلوا مؤكدين', stateAfterVoidTry.status === 'confirmed' && stateAfterVoidTry.notes === 1, JSON.stringify(stateAfterVoidTry));

/* 4e) تحصيل من سطر مستند مش مفتوح: يترفض، مش يسقط على كل الفواتير */
const collBefore = await p.evaluate(() => (db.collections || []).length);
const bogus = await p.evaluate((cust) => { try { openSettlement('in', cust, 'NO-SUCH-DOC'); return 'opened' } catch (e) { return 'threw' } }, cust);
await sleep(800);
const bogusRows = await p.evaluate(() => document.querySelectorAll('.st-alloc').length);
const bogusToast = await toast();
await p.evaluate(() => { try { closeModal() } catch (e) {} });
check('collect: سطر مش مفتوح يترفض مش يسقط على غيره', bogusRows === 0 && /مش مفتوح|مش مرحّل|ملغي/.test(bogusToast), `rows ${bogusRows} «${bogusToast.slice(0, 60)}»`);

/* 4g) «متبقي» بينقص بقيمة الإشعار المؤكد، ومجموع المتبقي يساوي رصيد العميل */
const g0 = await snap();
const gParty0 = await p.evaluate((c) => (typeof lfPartyOpen === 'function') ? +lfPartyOpen(c, 'sales') : null, cust);
await openDoc('sales', 'si'); await partner(cust); await line(2, 50); await confirmDoc();
const gInv = await p.evaluate(() => (db.docs || []).filter(d => d.type === 'invoice').slice(-1)[0] || {});
await openDoc('sales', 'cn');
await p.evaluate((no) => { const sels = [...document.querySelectorAll('#main select')]; const src = sels.find(x => [...x.options].some(o => /INV-/.test(o.text))); if (src) { const i = [...src.options].findIndex(o => o.text.includes(no)); if (i >= 0) { src.selectedIndex = i; src.dispatchEvent(new Event('change', { bubbles: true })); } } }, gInv.no);
await sleep(900);
await line(1, 50); await confirmDoc();
await p.evaluate(() => go('sales', 'si')); await sleep(700);
const gBefore = { partyOpen: gParty0 };
const gState = await p.evaluate((no) => {
  const d = (db.docs || []).find(x => x.no === no) || {};
  const rows = [...document.querySelectorAll('#main tr')].filter(r => r.innerText.includes(no));
  const cells = rows.length ? [...rows[0].querySelectorAll('td')].map(td => (td.innerText || '').trim()) : [];
  const hasFn = typeof docOpenAmount === 'function';
  const o = hasFn ? docOpenAmount(d) : null, paid = docPaid(d), cred = (typeof docCredited === 'function') ? docCredited(d) : null;
  return { docOpen: o, hasFn, total: +d.total || 0, paid: +paid.toFixed(2), credited: cred, consistent: hasFn && Math.abs(o - Math.max(0, (+d.total || 0) - paid - cred)) < 0.011, rowCells: cells,
    partyOpen: (typeof lfPartyOpen === 'function') ? +lfPartyOpen(d.partner, 'sales') : null };
}, gInv.no);
const g1 = await snap();
check('credit: الإشعار اتخصم من متبقي الفاتورة', gState.hasFn && near(gState.credited, 50) && gState.consistent, `open ${gState.docOpen} total ${gState.total} paid ${gState.paid} credited ${gState.credited}`);
check('credit: القايمة بتعرض نفس الرقم', (gState.rowCells || []).some(c => /^50(\.00)?/.test(c)), `row ${JSON.stringify(gState.rowCells).slice(0, 160)}`);
check('credit: رصيد العميل اتحرك بالمتبقي بس', near((gState.partyOpen || 0) - (gBefore.partyOpen || 0), 50), `${gBefore.partyOpen} -> ${gState.partyOpen} (فاتورة 100 ناقص إشعار 50)`);
check('credit: العملاء في الدفاتر اتحركوا بالصح', near(d(g0, g1, N.ar), 50), `${d(g0, g1, N.ar)}`);

/* 4h) الإلغاء من داخل شاشة المستند (مش من السطر) — نفس الحراس */
await p.evaluate(() => go('sales', 'si')); await sleep(700);
await p.evaluate((no) => {
  const rows = [...document.querySelectorAll('#main tr')].filter(r => r.innerText.includes(no));
  const btn = rows.length ? rows[0].querySelector('button[title="تفاصيل"]') : null; if (btn) btn.click();
}, gInv.no);
await sleep(1000);
const innerVoid = await p.evaluate(() => {
  const m = [...document.querySelectorAll('.modal,.dlg')].filter(x => x.getBoundingClientRect().height > 0).pop();
  if (!m) return { clicked: 'no modal' };
  const b = [...m.querySelectorAll('button,.btn')].find(x => /إلغاء المستند|إلغاء/.test(x.innerText || ''));
  if (!b) return { clicked: 'no void button' };
  b.click(); return { clicked: 'clicked' };
});
await sleep(900);
const innerMsg = await p.evaluate(() => { const m = [...document.querySelectorAll('.modal,.dlg')].filter(x => x.getBoundingClientRect().height > 0).pop(); return m ? (m.innerText || '').replace(/\s+/g, ' ') : ''; });
const g2 = await snap();
check('void من شاشة المستند: نفس الرفض', innerVoid.clicked === 'clicked' && /إشعارات مؤكدة|إشعار/.test(innerMsg), `«${innerMsg.slice(0, 70)}»`);
check('void من شاشة المستند: ماغيّرش رصيد', Object.keys(allDelta(g1, g2)).length === 0, JSON.stringify(allDelta(g1, g2)));
await p.evaluate(() => { try { closeModal() } catch (e) {} });
await sleep(500);

await ensurePage();
/* 4i) عكس قيد مستند من شاشة القيود: يترفض ويوجّه لإلغاء المستند */
await openDoc('sales', 'si'); await partner(cust); await line(1, 100); await confirmDoc();
const jInv = await p.evaluate(() => (db.docs || []).filter(d => d.type === 'invoice').slice(-1)[0] || {});
const jBefore2 = await p.evaluate(() => (db.journals || []).length);
const jRev = await p.evaluate((no) => {
  const j = (db.journals || []).filter(x => String(x.ref || '') === no).slice(-1)[0];
  if (!j) return 'no entry';
  try { jeReverse(j.id); return 'called' } catch (e) { return 'threw ' + e.message }
}, jInv.no);
await sleep(900);
/* على البناء القديم بيطلع تأكيد «اعكس» — بنضغطه عشان النتيجة تبان فعلًا */
const revClicked = await p.evaluate(() => { const m = [...document.querySelectorAll('.modal,.dlg')].filter(x => x.getBoundingClientRect().height > 0).pop(); if (!m) return 'no dialog'; const b = [...m.querySelectorAll('button,.btn')].find(x => /^اعكس|اعكس$/.test((x.innerText || '').trim())); if (!b) return 'no button'; b.click(); return 'clicked'; });
await sleep(1800);
const jAfter2 = await p.evaluate(() => (db.journals || []).length);
const jMsg = await toast();
check('journal: عكس قيد مستند مرحّل اترفض', jAfter2 === jBefore2 && /المستند|مابيتعكشش/.test(jMsg), `${jRev} ${revClicked} journals ${jBefore2}->${jAfter2} «${jMsg.slice(0, 60)}»`);

/* 4j) إشعار مربوط بفاتورة ملغية: رصيد الطرف وكشف الحساب يفضلوا متفقين */
const gapNow = () => p.evaluate((c) => {
  const party = (typeof lfPartyOpen === 'function') ? +lfPartyOpen(c, 'sales') : null;
  const st = (typeof csRows === 'function') ? (csRows().find(r => r.name === c) || {}).bal : null;
  return { party, st, gap: (party === null || st === null) ? null : +(party - st).toFixed(2) };
}, cust);
const gapBefore = await gapNow();
/* زوج جديد: فاتورة 100 وإشعار 50 مربوط بيها، وبعدين الفاتورة تتلغي زي ما كانت
   بتتلغي قبل الحارس (بيانات قديمة) */
await openDoc('sales', 'si'); await partner(cust); await line(1, 100); await confirmDoc();
const pairInv = await p.evaluate(() => (db.docs || []).filter(d => d.type === 'invoice').slice(-1)[0] || {});
await openDoc('sales', 'cn');
await p.evaluate((no) => { const sels = [...document.querySelectorAll('#main select')]; const src = sels.find(x => [...x.options].some(o => /INV-/.test(o.text))); if (src) { const i = [...src.options].findIndex(o => o.text.includes(no)); if (i >= 0) { src.selectedIndex = i; src.dispatchEvent(new Event('change', { bubbles: true })); } } }, pairInv.no);
await sleep(700);
await line(1, 50); await confirmDoc();
const pairNote = await p.evaluate((no) => {
  const inv = (db.docs || []).find(x => x.no === no) || {};
  const note = (db.docs || []).filter(x => x.type === 'credit' && String(x.source || '') === String(inv.id)).slice(-1)[0];
  if (!note) return null;
  inv.status = 'cancelled'; inv.voidedAt = new Date().toISOString();   /* بيانات قديمة: قبل الحارس */
  if (typeof save === 'function') save();
  return { note: note.no, id: note.id };
}, pairInv.no);
await sleep(1200);
const gapAfter = await gapNow();
check('balance: رصيد الطرف وكشف الحساب يفضلوا متفقين بعد إلغاء فاتورة عليها إشعار',
  !!pairNote && gapBefore.gap !== null && gapAfter.gap !== null && Math.abs(gapAfter.gap - gapBefore.gap) < 0.011,
  `note ${pairNote && pairNote.note} gap ${gapBefore.gap} -> ${gapAfter.gap} (party ${gapAfter.party} / statement ${gapAfter.st})`);

/* 4k) الشريحة في شاشة المستند بتوري الإشعار الملغي */
const chainState = await p.evaluate((no) => {
  const inv = (db.docs || []).find(x => x.no === no) || {};
  const note = (db.docs || []).filter(x => x.type === 'credit' && String(x.source || '') === String(inv.id)).slice(-1)[0];
  if (note && note.status !== 'cancelled') { note.status = 'cancelled'; note.voidedAt = new Date().toISOString(); if (typeof save === 'function') save(); }
  const html = (typeof docChainLinks === 'function') ? docChainLinks(inv) : '';
  return { text: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), cancelled: /ملغي/.test(html) };
}, pairInv.no);
check('chain: الشريحة بتوري الإشعار الملغي', chainState.cancelled, (chainState.text || '').slice(0, 90));

await ensurePage();
/* 4f) الإشعار اللي بيفتح من رفض الإلغاء بيوصل بالمبلغ المتحصّل مش بكمية صفر */
await openDoc('sales', 'si'); await partner(cust); await line(2, 50); await confirmDoc();
const payInv = await p.evaluate(() => (db.docs || []).filter(d => d.type === 'invoice').slice(-1)[0] || {});
await p.evaluate(() => go('sales', 'si')); await sleep(700);
await p.evaluate((no) => {
  const rows = [...document.querySelectorAll('#main tr')].filter(r => r.innerText.includes(no));
  const btn = rows.length ? rows[0].querySelector('button[title="تحصيل"]') : null; if (btn) btn.click();
}, payInv.no);
await sleep(1200);
await p.evaluate(() => { const e = document.getElementById('st_amt'); if (e) { e.value = '50'; e.dispatchEvent(new Event('input', { bubbles: true })); } const a = document.querySelector('.st-alloc'); if (a) { a.value = '50'; a.dispatchEvent(new Event('input', { bubbles: true })); } if (typeof stRecalc === 'function') stRecalc(); });
await sleep(400);
await p.evaluate(() => { const c = [...document.querySelectorAll('.modal button,.dlg button')].filter(x => /تسجيل/.test(x.innerText || '')); if (c.length) c[c.length - 1].click(); });
await sleep(1800);
await p.evaluate(() => go('sales', 'si')); await sleep(700);
await p.evaluate((no) => {
  const rows = [...document.querySelectorAll('#main tr')].filter(r => r.innerText.includes(no));
  const btn = rows.length ? rows[0].querySelector('button[title="إلغاء المستند"]') : null; if (btn) btn.click();
}, payInv.no);
await sleep(900);
const cnOpened = await p.evaluate(() => { const m = [...document.querySelectorAll('.modal,.dlg')].filter(x => x.getBoundingClientRect().height > 0).pop(); if (!m) return 'no modal'; const b = [...m.querySelectorAll('button,.btn')].find(x => /إشعار دائن/.test(x.innerText || '')); if (!b) return 'no button'; b.click(); return 'clicked'; });
await sleep(1500);
const cnForm = await p.evaluate(() => ({ qty: DOC && DOC.lines && DOC.lines[0] ? +DOC.lines[0].qty : null, total: DOC ? (typeof docTotals === 'function' ? +docTotals(DOC).total : null) : null, source: DOC ? DOC.source : null }));
check('void: الإشعار من رسالة الرفض بيوصل بالمبلغ', cnOpened === 'clicked' && cnForm.qty === 1 && near(cnForm.total, 50), `${cnOpened} qty=${cnForm.qty} total=${cnForm.total}`);
await p.evaluate(() => { try { DOC = null; go('sales', 'si'); } catch (e) {} });
await sleep(800);
s6 = await snap();   /* خطوات الإشعار غيّرت الدفتر: الأرصدة بتتقاس من هنا */

await ensurePage();
await b.close();
const fails = R.filter(x => !x.ok);
console.log(`\nmoney paths part 1 — build ${stamp} — ${URL_}`);
for (const r of R) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  [${r.detail}]`);
console.log(`\n${R.length - fails.length}/${R.length} passed`);

/* الجزء التاني في ملف لوحده لأن السكربت كله أطول من مهلة أمر واحد.
   هنا بنشغّله ونورّث كود الخروج: فشل أي جزء = فشل الأمر كله. */
if (process.argv.includes('--no-part2')) { process.exit(fails.length ? 1 : 0) }
import('child_process').then(({ spawnSync }) => {
  const args = [new URL('./moneypaths2.mjs', import.meta.url).pathname];
  if (URL_) args.push('--url=' + URL_);
  if (TEN) args.push('--tenant=' + TEN);
  if (ITEM) args.push('--item=' + ITEM);
  const r2 = spawnSync(process.execPath, args, { stdio: 'inherit' });
  process.exit(fails.length || r2.status !== 0 ? 1 : 0);
});
