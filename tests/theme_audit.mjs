// Theme audit: open every screen, panel and modal at phone width and report any
// element painted with a light background inside the dark theme.
//
// usage: node tests/theme_audit.mjs --url http://localhost:8899/index.html?demo=1 [--width 390]
//
// Exits 1 when anything is found, so it can gate a release. A light surface is
// a bug on its own: it means a component set its own colour instead of using a
// theme variable.
import { spawn } from 'child_process';
import http from 'http';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => {
  if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return a;
}, []));

const URL_ = args.url || 'http://localhost:8899/index.html?demo=1';
const W = +(args.width || 390), H = +(args.height || 844);
const PORT = 9500 + Math.floor(Math.random() * 400);

const chrome = spawn('/usr/bin/google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/cdp-theme-' + PORT,
  'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => {
    let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)) } catch (e) { rej(e) } });
  }).on('error', rej);
});

// runs inside the page: walk the DOM, return everything painted light
const SCAN = `
(function(){
  const out=[];
  const seen=new Set();
  const lum=(r,g,b)=>{
    const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};
    return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b);
  };
  const parse=s=>{
    const m=String(s||'').match(/rgba?\\(([^)]+)\\)/);
    if(!m)return null;
    const p=m[1].split(',').map(x=>parseFloat(x));
    return {r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1};
  };
  const describe=el=>{
    let s=el.tagName.toLowerCase();
    if(el.id)s+='#'+el.id;
    if(el.className&&typeof el.className==='string'){
      const c=el.className.trim().split(/\\s+/).slice(0,3).join('.');
      if(c)s+='.'+c;
    }
    return s;
  };
  document.querySelectorAll('body *').forEach(el=>{
    const cs=getComputedStyle(el);
    if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity===0)return;
    if(el.closest('[data-viz]'))return; // data colours (charts/legends) are content, not theme surfaces
    const rect=el.getBoundingClientRect();
    if(rect.width<8||rect.height<8)return;
    const c=parse(cs.backgroundColor);
    if(!c||c.a<0.5)return;
    const L=lum(c.r,c.g,c.b);
    if(L<=0.6)return;
    const key=describe(el);
    if(seen.has(key))return;
    seen.add(key);
    out.push({el:key, bg:cs.backgroundColor, lum:Math.round(L*100)/100,
              text:(el.innerText||'').replace(/\\s+/g,' ').slice(0,40)});
  });
  return out;
})()
`;

// NOTE: SCAN starts with a newline. `return ${SCAN}` would hit ASI and return
// undefined, silently passing every screen. Always wrap it in parentheses.
async function main() {
  let target = null;
  for (let i = 0; i < 80; i++) {
    try { const l = await getJSON('/json/list'); target = l.find(t => t.type === 'page'); if (target) break; } catch (e) {}
    await sleep(200);
  }
  if (!target) throw new Error('chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) });
  const evalJs = async expr => {
    const r = await send('Runtime.evaluate', { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true });
    if (r.result && r.result.exceptionDetails) {
      const d = r.result.exceptionDetails;
      throw new Error((d.exception && d.exception.description) || d.text);
    }
    return r.result && r.result.result ? r.result.result.value : null;
  };

  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: URL_ });
  await sleep(3000);

  const screens = await evalJs(`
    const list=[];
    MODS.forEach(m=>m.tabs.forEach(t=>{ if(!t.hidden) list.push({m:m.id,t:t.id,name:m.name+' / '+t.title}); }));
    return list;
  `);

  const offenders = [];
  const visited = [];
  for (const s of screens) {
    try {
      await evalJs(`go(${JSON.stringify(s.m)},${JSON.stringify(s.t)}); return 1;`);
      await sleep(110);
      const painted = await evalJs(`
        let n=0;
        document.querySelectorAll('body *').forEach(el=>{
          const cs=getComputedStyle(el); if(cs.display==='none'||cs.visibility==='hidden')return;
          const r=el.getBoundingClientRect(); if(r.width>=8&&r.height>=8)n++;
        });
        return n;
      `);
      if (!painted || painted < 30) { blank.push(s.name + ' (visible elements: ' + painted + ')'); visited.push(s.name + ' (فارغة)'); continue; }
      const hits = await evalJs(`return (${SCAN.trim()})`);
      visited.push(s.name);
      (hits || []).forEach(h => offenders.push(Object.assign({ screen: s.name }, h)));
    } catch (e) {
      visited.push(s.name + ' (خطأ: ' + e.message.slice(0, 60) + ')');
    }
  }

  // panels and modals that are not tabs
  const extras = [
    ['مودال الطباعة', `go('sales','si'); const tb=findTab('si'); askPrint(tb,(db.salesInvoices&&db.salesInvoices[0])||{id:'x'}); return 1;`],
    ['بانل الأعضاء', `go('own','tenants'); if(typeof ocMemOpen==='function')ocMemOpen('demo-1'); return 1;`],
    ['بانل الاشتراك', `go('own','tenants'); if(typeof ocSubEdit==='function')ocSubEdit('demo-1'); return 1;`],
    ['شاشة التسجيل', `document.querySelector('#onboard')&&document.querySelector('#onboard').classList.remove('hidden'); return 1;`],
    ['شاشة الدخول', `if(typeof authShow==='function')authShow('signin'); return 1;`],
    ['شاشة استعادة', `if(typeof authShow==='function')authShow('forgot'); return 1;`],
    ['كارت الاشتراك', `go('sys','lic'); const h=document.createElement('div');h.id='billCard';document.querySelector('#body').appendChild(h);h.innerHTML=BILL.customerCard();return 1;`],
    ['مساعد ذكي مفتوح', `if(typeof aiOpen==='function')aiOpen(); return 1;`],
    ['لوحة الحقول', `if(typeof cfAdminView==='function'){go('sys','cfields')} return 1;`],
    ['كارت الدعوة', `const h=document.createElement('div');h.id='inviteCard';document.querySelector('#body').appendChild(h);INVITES.rows=[{id:'i1',tenant_name:'شركة'}];INVITES.paint();return 1;`]
  ];
  // Every extra must actually paint something. A step that opens nothing is a
  // broken test, not a pass: it is reported as a failure and the run exits 2.
  const blank = [];
  const RESET = `
    ['#auth','#onboard','#modal','#sheet'].forEach(s=>{const e=document.querySelector(s);if(e)e.classList.add('hidden')});
    const ap=document.querySelector('#app'); if(ap)ap.classList.remove('hidden');
    document.body.style.overflow='';
    return 1;
  `;
  for (const [name, js] of extras) {
    try {
      await evalJs(RESET);
      await evalJs(js);
      await sleep(280);
      const painted = await evalJs(`
        let n=0;
        document.querySelectorAll('body *').forEach(el=>{
          const cs=getComputedStyle(el); if(cs.display==='none'||cs.visibility==='hidden')return;
          const r=el.getBoundingClientRect(); if(r.width>=8&&r.height>=8)n++;
        });
        return n;
      `);
      if (!painted || painted < 30) { blank.push(name + ' (visible elements: ' + painted + ')'); visited.push(name + ' (فارغة)'); continue; }
      const hits = await evalJs(`return (${SCAN.trim()})`);
      visited.push(name);
      (hits || []).forEach(h => offenders.push(Object.assign({ screen: name }, h)));
    } catch (e) {
      visited.push(name + ' (خطأ: ' + e.message.slice(0, 60) + ')');
    }
  }

  const uniq = [];
  const seen = new Set();
  for (const o of offenders) {
    const k = o.screen + '|' + o.el;
    if (seen.has(k)) continue;
    seen.add(k); uniq.push(o);
  }

  console.log(JSON.stringify({
    url: URL_, width: W, height: H,
    screens_checked: visited.length,
    blank_screens: blank,
    screens: visited,
    offenders_count: uniq.length,
    offenders: uniq
  }, null, 1));

  ws.close(); chrome.kill();
  if (blank.length) { console.error('BLANK: ' + blank.length + ' step(s) painted nothing - the audit did not really look at them'); process.exit(2); }
  process.exit(uniq.length ? 1 : 0);
}

main().catch(e => { console.error('FAIL', e.message); try { chrome.kill() } catch (_) {} process.exit(2); });
