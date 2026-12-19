// جولة صيد على كل شاشات البرنامج: أزرار ميتة، «—» في الجداول، نص إنجليزي،
// أخطاء JS، وتجاوز أفقي على الموبايل. بيطبع جدول بالعيوب.
//
//   node tests/sweep.mjs            # كل الشاشات على 1440
//   node tests/sweep.mjs --mobile   # نفس الشاشات على 390
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const MOBILE = args.includes('--mobile');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html?demo=1';
const PORT = 9300 + Math.floor(Math.random() * 300);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/cdp-sweep-' + PORT, 'about:blank'], { stdio: 'ignore', env: { ...process.env, TZ: 'Africa/Cairo' } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = p => new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)) } catch (e) { rej(e) } }); }).on('error', rej); });

async function main() {
  let target = null;
  for (let i = 0; i < 60; i++) { try { const l = await getJSON('/json/list'); target = l.find(t => t.type === 'page'); if (target) break; } catch (e) { } await sleep(200); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); let errs = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errs.push(((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text || '').split('\n')[0]);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map(a => a.value || a.description || '').join(' ').split('\n')[0]);
  });
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: MOBILE ? 390 : 1440, height: MOBILE ? 844 : 900, deviceScaleFactor: 1, mobile: MOBILE });
  await send('Page.navigate', { url: URL_ });
  await sleep(4500);

  const run = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true });
    if (r.result && r.result.exceptionDetails) return { __err: String((r.result.exceptionDetails.exception || {}).description || r.result.exceptionDetails.text).split('\n')[0] };
    return r.result && r.result.result ? r.result.result.value : null;
  };

  const screens = await run(`
    const out=[];
    MODS.forEach(m=>m.tabs.forEach(t=>{ if(!t.hidden && screenRight(m.id,t.id,'view')) out.push(m.id+'/'+t.id); }));
    return JSON.stringify(out);
  `);
  const list = JSON.parse(screens || '[]');
  const rows = [];
  for (const s of list) {
    const [mid, tid] = s.split('/');
    errs = [];
    const r = await run(`
      go('${mid}','${tid}');
      await new Promise(r=>setTimeout(r,${MOBILE ? 180 : 160}));
      const main=document.querySelector('#main');
      const txt=main.innerText||'';
      const dead=[];
      main.querySelectorAll('[onclick]').forEach(e=>{
        const c=String(e.getAttribute('onclick')||'').trim();
        const m=c.match(/^\\s*([A-Za-z_$][\\w$]*)\\s*\\(/);
        if(m && typeof window[m[1]]!=='function') dead.push((e.textContent||'').trim().slice(0,18)+'→'+m[1]);
      });
      const dashes=[...main.querySelectorAll('table.tbl tbody td')].filter(td=>(td.textContent||'').trim()==='—').length;
      /* الإنجليزي اللي يهمنا هو اللي في واجهة (ليبل/عمود/زرار/خانة) مش بيانات
         المستخدم زي أسماء الأصناف (LED) أو البنوك (CIB) أو الإيميلات */
      const uiTxt=[...main.querySelectorAll('label,th,button,h3,h4,option,.badge,.set-hint')]
        .map(e=>(e.textContent||'')+' '+(e.getAttribute&&e.getAttribute('placeholder')||'')).join(' ');
      const inputs=[...main.querySelectorAll('input[placeholder]')].map(e=>e.getAttribute('placeholder')).join(' ');
      const latin=((uiTxt+' '+inputs).match(/[A-Za-z]{3,}/g)||[]).filter(w=>!/^(PDF|Excel|CSV|JSON|AND|OR|EN|CN|AR|API|SKU|ID|TANTAWE|EGP|USD|SAR|AED|UTC|PNG|SVG|A4|A5|QR|mm|px|RTL|LTR|CIB|IBAN|ETA|EGS|RCPT|PAY|REC|EXP|GRN|BILL|PVC|LED|LOT|INV|RFQ|SES|WEB|SET|MTR|ADJ|DELTA|BARAKA)$/i.test(w));
      const latinU=[...new Set(latin)].slice(0,6);
      const ov=main.scrollWidth-(main.clientWidth||0);
      return JSON.stringify({dead,dashes,latin:latinU,overflow:Math.max(0,ov),len:txt.length});
    `);
    if (!r || r.__err) { rows.push({ s, err: (r && r.__err) || 'render failed' }); continue; }
    const o = JSON.parse(r);
    rows.push({ s, ...o, jsErr: errs.length ? errs[0] : '' });
  }

  const bad = rows.filter(x => x.err || x.jsErr || (x.dead && x.dead.length) || x.dashes > 0 || (x.latin && x.latin.length) || (MOBILE && x.overflow > 2));
  console.log(`شاشات: ${rows.length} · فيها حاجة: ${bad.length}`);
  bad.forEach(x => {
    const bits = [];
    if (x.err) bits.push('فشل رسم: ' + x.err);
    if (x.jsErr) bits.push('JS: ' + x.jsErr.slice(0, 70));
    if (x.dead && x.dead.length) bits.push('أزرار ميتة: ' + x.dead.slice(0, 4).join(', '));
    if (x.dashes) bits.push('«—» × ' + x.dashes);
    if (x.latin && x.latin.length) bits.push('إنجليزي: ' + x.latin.join(', '));
    if (MOBILE && x.overflow > 2) bits.push('تجاوز أفقي: ' + x.overflow + 'px');
    console.log('  ' + x.s.padEnd(16) + ' ' + bits.join(' · '));
  });
  ws.close(); chrome.kill();
  process.exit(0);
}
main().catch(e => { console.error('FAIL', e.message); try { chrome.kill() } catch (_) { } process.exit(1); });
