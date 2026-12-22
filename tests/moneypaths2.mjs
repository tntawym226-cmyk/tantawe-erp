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

/* 5) تحصيل: 150 */
let s6 = await snap();
await openRec('sales', 'col'); await setv('rf_cust', cust); await setv('rf_chan', chan); await setv('rf_amt', '150'); await saveRec();
let s7 = await snap();
check('receive: الخزينة +150', near(d(s6, s7, N.cash), 150), `${d(s6, s7, N.cash)}`);
check('receive: العملاء -150', near(d(s6, s7, N.ar), -150), `${d(s6, s7, N.ar)}`);
check('receive: الميزان متوازن', near(s7.dr, s7.cr), `${s7.dr}/${s7.cr}`);

await ensurePage();
/* 5b) إلغاء فاتورة مشتريات: القيود تتعكس، والمستند يفضل في السجل ملغي */
await ensurePage();
const pb0 = await snap();
await openDoc('pur', 'pi'); await partner(vnd); await line(2, 50); await confirmDoc();
const pBill = await p.evaluate(() => (db.docs || []).filter(d => d.type === 'bill').slice(-1)[0] || {});
await p.evaluate(() => go('pur', 'pi')); await sleep(700);
const pbClicked = await p.evaluate((no) => {
  const rows = [...document.querySelectorAll('#main tr')].filter(r => r.innerText.includes(no));
  const btn = rows.length ? rows[0].querySelector('button[title="إلغاء المستند"]') : null;
  if (!btn) return 'no button'; btn.click(); return 'clicked';
}, pBill.no || '');
await sleep(700);
await p.evaluate(() => { const m = [...document.querySelectorAll('.modal,.dlg')].filter(x => x.getBoundingClientRect().height > 0).pop(); if (m) { const ok = [...m.querySelectorAll('button,.btn')].filter(x => /إلغاء المستند|إلغاء|نعم|تم/.test(x.innerText || '')).pop(); if (ok) ok.click(); } });
await sleep(1500);
const pb1 = await snap();
const pbState = await p.evaluate((no) => { const d = (db.docs || []).find(x => x.no === no) || {}; return { status: d.status, present: !!d.no }; }, pBill.no || '');
check('void شراء: القيود اتعكست والمستند ملغي', pbClicked === 'clicked' && pbState.status === 'cancelled' && Object.keys(allDelta(pb0, pb1)).length === 0, `${pbClicked} ${JSON.stringify(pbState)} ${JSON.stringify(allDelta(pb0, pb1))}`);

/* 5c) فاتورة مشتريات عليها إشعار مدين مؤكد: ميتلغيش */
const pq0 = await snap();
await openDoc('pur', 'pi'); await partner(vnd); await line(1, 60); await confirmDoc();
const pBill2 = await p.evaluate(() => (db.docs || []).filter(d => d.type === 'bill').slice(-1)[0] || {});
await openDoc('pur', 'pan');
await p.evaluate((no) => { const sels = [...document.querySelectorAll('#main select')]; const src = sels.find(x => [...x.options].some(o => /BILL-/.test(o.text))); if (src) { const i = [...src.options].findIndex(o => o.text.includes(no)); if (i >= 0) { src.selectedIndex = i; src.dispatchEvent(new Event('change', { bubbles: true })); } } }, pBill2.no);
await sleep(700);
await line(1, 60); await confirmDoc();
const dnMade = await p.evaluate((no) => {
  const dn = (db.docs || []).filter(x => x.type === 'debit' && x.status === 'confirmed').slice(-1)[0];
  const bill = (db.docs || []).find(x => x.no === no) || {};
  return { dn: dn && dn.no, source: dn && dn.source, billId: bill.id, linked: !!(dn && String(dn.source || '') === String(bill.id)) };
}, pBill2.no);
check('void شراء: الإشعار المدين اتسجل ومربوط بالفاتورة', dnMade.linked, JSON.stringify(dnMade));
await p.evaluate(() => go('pur', 'pi')); await sleep(700);
const pvTry = await p.evaluate((no) => {
  const rows = [...document.querySelectorAll('#main tr')].filter(r => r.innerText.includes(no));
  const btn = rows.length ? rows[0].querySelector('button[title="إلغاء المستند"]') : null;
  if (!btn) return 'no button'; btn.click(); return 'clicked';
}, pBill2.no || '');
await sleep(800);
const pvMsg = await p.evaluate(() => { const m = [...document.querySelectorAll('.modal,.dlg')].filter(x => x.getBoundingClientRect().height > 0).pop(); return m ? (m.innerText || '').replace(/\s+/g, ' ') : ''; });
const pq1 = await snap();
check('void شراء: فاتورة عليها إشعار مدين اترفضت', pvTry === 'clicked' && /إشعارات مؤكدة|إشعار/.test(pvMsg) && Object.keys(allDelta(pq0, pq1)).length === 0, `«${pvMsg.slice(0, 70)}»`);
await p.evaluate(() => { try { closeModal() } catch (e) {} });

/* 5d) الشارة والبوابة من مصدر واحد: تجربة منتهية = الشارة تقول كده والحفظ مرفوض */
await ensurePage();
const origLic = await p.evaluate(() => (typeof LIC_ST !== 'undefined') ? LIC_ST : null);
const setLic = (st) => p.evaluate((v) => { LIC_ST = v; if (typeof licPaint === 'function') licPaint(); }, st);
const badgeText = () => p.evaluate(() => { const e = document.querySelector('#licBadge'); return e ? e.textContent.trim() : '' });
await p.evaluate(() => { try { accSyncState = ''; if (typeof accMarkUnsent === 'function') accMarkUnsent(false) } catch (e) {} });
await setLic({ mode: 'trial', daysLeft: 0, expired: true, trialStart: '2026-12-01' });
await sleep(300);
const expBadge = await badgeText();
const je0 = await p.evaluate(() => (db.journals || []).length);
const expSave = await p.evaluate(() => { try { return save() } catch (e) { return 'threw' } });
await sleep(600);
const expToast = await toast();
const je1 = await p.evaluate(() => (db.journals || []).length);
check('licence: تجربة منتهية — الشارة تقول الحفظ واقف', /الحفظ واقف|خلصت/.test(expBadge), `badge «${expBadge}»`);
check('licence: تجربة منتهية — الحفظ مرفوض فعلاً', expSave === false && je1 === je0 && /التجربة|التفعيل/.test(expToast), `save=${expSave} journals ${je0}->${je1} «${expToast.slice(0, 50)}»`);
await p.evaluate(() => { try { closeModal() } catch (e) {} });
await p.evaluate(() => { try { accSyncState = ''; if (typeof accMarkUnsent === 'function') accMarkUnsent(false) } catch (e) {} });
await setLic({ mode: 'trial', daysLeft: 1, expired: false, trialStart: '2026-12-01' });
await sleep(300);
const dayBadge = await badgeText();
const je2 = await p.evaluate(() => (db.journals || []).length);
const daySave = await p.evaluate(() => { try { return save() } catch (e) { return 'threw' } });
await sleep(400);
const je3 = await p.evaluate(() => (db.journals || []).length);
check('licence: فاضل يوم — الشارة تقول يوم والحفظ شغال', /1/.test(dayBadge) && !/الحفظ واقف/.test(dayBadge) && daySave !== false, `badge «${dayBadge}» save=${daySave} journals ${je2}->${je3}`);
await p.evaluate(() => { try { closeModal() } catch (e) {} });
/* نرجّع حالة قابلة للكتابة لأقسام باقي السكربت، وننضّف شارة الرفع */
await p.evaluate(() => { try { accSyncState = ''; if (typeof accMarkUnsent === 'function') accMarkUnsent(false) } catch (e) {} });
await setLic({ mode: 'trial', daysLeft: 30, expired: false, trialStart: '2026-12-01' });
await sleep(500);

/* 6) إقفال فترة: نقفل لحد تاريخ، ونسجّل سند جوّه الفترة، ونتأكد إنه اترفض */
await p.evaluate(() => go('acc', 'periods')); await sleep(700);
const lockBefore = await p.evaluate(() => lockUntil());
const closeTo = '2026-11-30';
await mask('perUntil', closeTo);
await p.evaluate(() => { const c = [...document.querySelectorAll('#main button,#main .btn')].filter(x => x.getBoundingClientRect().height > 0); const btn = c.find(x => /اقفل الفترة/.test(x.innerText || '')); if (btn) btn.click(); });
await sleep(1500);
const lockAfter = await p.evaluate(() => lockUntil());
check('close: القفل اتظبط', lockAfter === closeTo, `${lockAfter} (كان ${lockBefore || 'مفتوح'})`);
const jBefore = await p.evaluate(() => (db.journals || []).length);
await openRec('sales', 'col'); await mask('rf_dt', '2026-11-15'); await setv('rf_cust', cust); await setv('rf_chan', chan); await setv('rf_amt', '50'); await saveRec();
const msg = await toast();
const jAfter = await p.evaluate(() => (db.journals || []).length);
check('close: سند جوّه الفترة اترفض', /مقفول/.test(msg) && jAfter === jBefore, `«${msg.slice(0, 60)}» journals ${jBefore}->${jAfter}`);
/* نرجّع القفل زي ما كان */
await p.evaluate(() => go('acc', 'periods')); await sleep(600);
if (lockBefore) { await mask('perUntil', lockBefore); await p.evaluate(() => { const c = [...document.querySelectorAll('#main button,#main .btn')].filter(x => x.getBoundingClientRect().height > 0); const btn = c.find(x => /اقفل الفترة/.test(x.innerText || '')); if (btn) btn.click(); }); await sleep(1200); }
else { await p.evaluate(() => { const c = [...document.querySelectorAll('#main button,#main .btn')].filter(x => x.getBoundingClientRect().height > 0); const btn = c.find(x => /فتح الفترة/.test(x.innerText || '')); if (btn) btn.click(); }); await sleep(700);
  await p.evaluate(() => { const m = [...document.querySelectorAll('.modal,.dlg')].filter(x => x.getBoundingClientRect().height > 0).pop(); if (m) { const ok = [...m.querySelectorAll('button,.btn')].find(x => /افتح|تم|موافق|نعم/.test(x.innerText || '')); if (ok) ok.click(); } }); await sleep(1200); }
check('close: القفل رجع زي ما كان', (await p.evaluate(() => lockUntil())) === (lockBefore || ''), `${await p.evaluate(() => lockUntil())} vs ${lockBefore || 'مفتوح'}`);

await b.close();
const fails = R.filter(x => !x.ok);
console.log(`\nmoney paths part 2 — build ${stamp} — ${URL_}`);
for (const r of R) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  [${r.detail}]`);
console.log(`\n${R.length - fails.length}/${R.length} passed`);
process.exit(fails.length ? 1 : 0);
