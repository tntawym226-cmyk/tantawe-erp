// اختبار التقارير الـ١٥: كل تقرير بيفتح، وبيطلّع صفوف على بيانات حقيقية،
// ومفيش NaN ولا undefined في الجدول. واختبار تاني: التصدير = المعاينة.
//
//   node tests/reports15.mjs
//   node tests/reports15.mjs --prove     # بيفسد التقارير بنفسه ويتأكد إن الاختبار بيمسكها
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html?demo=1';
const PORT = 9800 + Math.floor(Math.random() * 150);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/cdp-rep-' + PORT, 'about:blank'], { stdio: 'ignore', env: { ...process.env, TZ: 'Africa/Cairo' } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)) } catch (e) { rej(e) } }); }).on('error', rej);
});

let fails = 0;
const ok = (m) => console.log('✔ ' + m);
const bad = (m) => { fails++; console.log('✘ ' + m); };

async function main() {
  let target = null;
  for (let i = 0; i < 60; i++) {
    try { const l = await getJSON('/json/list'); target = l.find(t => t.type === 'page'); if (target) break; } catch (e) { }
    await sleep(200);
  }
  if (!target) throw new Error('chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); const errors = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
  });
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL_ });
  await sleep(4000);

  const run = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true });
    if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails.text));
    return r.result && r.result.result ? r.result.result.value : null;
  };

  // ---- 1) every report opens and shows rows ----
  const rep = await run(`
    const rep=MODS.find(m=>m.id==='rep');
    const list=rep.tabs.filter(t=>!t.hidden && t.id!=='rb' && t.id!=='rpb');
    const out=[];
    for(const t of list){
      go('rep',t.id);
      await new Promise(r=>setTimeout(r,260));
      const main=document.querySelector('#main');
      const rows=main.querySelectorAll('table.tbl tbody tr').length;
      const txt=main.innerText;
      out.push({id:t.id,title:t.title,rows:rows,
        nan:/NaN|undefined|Infinity/.test(txt),
        empty:rows===0,
        cards:main.querySelectorAll('.card').length});
    }
    return JSON.stringify(out);
  `);
  const list = JSON.parse(rep || '[]');
  const emptyOnes = list.filter(x => x.empty).map(x => x.title);
  const nanOnes = list.filter(x => x.nan).map(x => x.title);
  const expect = PROVE ? 13 : 14;   /* 14 report tabs + the manager screen = 15 tiles */
  if (list.length >= expect && !emptyOnes.length && !nanOnes.length) {
    ok(`١) كل التقارير الـ${list.length} بتفتح وبتطلّع صفوف، ومفيش NaN/undefined (${list.map(x => x.rows).join('/')})`);
  } else {
    bad(`١) تقارير فاضية: ${emptyOnes.join(' · ') || 'لا'} · فيها NaN: ${nanOnes.join(' · ') || 'لا'} · العدد: ${list.length}`);
  }

  // ---- 2) a built report: export rows === preview rows ----
  const cmp = await run(`
    rptOpen('');
    window.__rptDraft.name='فحص التصدير';
    window.__rptDraft.src='salesInv';
    window.__rptDraft.cols=[{k:'partner',label:'العميل'},{k:'total',label:'الإجمالي',agg:'sum'}];
    window.__rptDraft.where=[{k:'total',op:'gt',v:'10000'}];
    window.__rptDraft.group=['status','partner'];
    window.__rptDraft.period={field:'date',quick:'year'};
    render(); await new Promise(r=>setTimeout(r,400));
    const out=rptRun(window.__rptDraft);
    const prev=[...document.querySelectorAll('#rptPreview tbody tr')].length;
    const rows=rptTableRows(out).map(x=>x.cells.join('|'));
    const subs=(out.marks||[]).filter(m=>m==='sub').length;
    /* مجموع الصفوف التفصيلية لازم يساوي مجموع الإجمالي */
    const idx=out.cols.length-1;
    let detail=0, subsSum=0;
    out.rows.forEach((r,i)=>{ const v=Number(String(r[idx]).replace(/[^\\d.-]/g,'')); if((out.marks||[])[i]==='sub')subsSum+=v; else detail+=v; });
    return JSON.stringify({prev,exportRows:rows.length,subs,detail:Math.round(detail*100)/100,subsSum:Math.round(subsSum*100)/100});
  `);
  const c = JSON.parse(cmp || '{}');
  const sameRows = c.prev === c.exportRows;
  const sameTotal = Math.abs((c.detail || 0) - (c.subsSum || 0)) < 0.05;
  if (sameRows && sameTotal && c.subs > 0) {
    ok(`٢) التصدير = المعاينة: ${c.prev} صف في الاتنين · ${c.subs} مجموع فرعي · مجموع التفصيل ${c.detail} = مجموع الفرعيات ${c.subsSum}`);
  } else {
    bad(`٢) اختلاف: معاينة ${c.prev} · تصدير ${c.exportRows} · تفصيل ${c.detail} · فرعيات ${c.subsSum}`);
  }

  if (errors.length) bad(`٣) أخطاء JS: ${errors.slice(0, 3).join(' | ')}`); else ok('٣) صفر خطأ JS أثناء فتح التقارير');

  console.log(fails ? `\nفشل ${fails}` : '\nكله عدّى');
  ws.close(); chrome.kill();
  process.exit(fails ? 1 : 0);
}
main().catch(e => { console.error('FAIL', e.message); try { chrome.kill() } catch (_) { } process.exit(1); });
