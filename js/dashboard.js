/* ============================================================
   Dashboard + chart primitives (inline SVG, no dependencies)
   ============================================================ */
const PALETTE=['#3fe0a4','#37bdf8','#8fe3c8','#ffc266','#ff8072','#9fb3ae','#7c8cff','#5ee0d0'];

function svgWrap(inner,w,h){
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;display:block;overflow:visible">${inner}</svg>`;
}
function axisTick(v){
  const a=Math.abs(v);
  if(a>=1e6)return (v/1e6).toFixed(a>=1e7?0:1).replace(/\.0$/,'')+'M';
  if(a>=1e3)return (v/1e3).toFixed(a>=1e4?0:1).replace(/\.0$/,'')+'k';
  /* محور بقيم ١/١/١/٠ كان بيبان غلط على دفتر فاضي */
  if(a<10&&Math.abs(v-Math.round(v))>0.05)return v.toFixed(1);
  return String(Math.round(v));
}
function niceMax(v){
  if(v<=0)return 10;
  const p=Math.pow(10,Math.floor(Math.log10(v)));
  const n=v/p;
  const m=n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10;
  return m*p;
}
/* grouped bars: series=[{name,color,data:[]}] */
/* رسم من غير بيانات = جملة مفهومة، مش محور بقيمة ١ ورسم فاضي */
function dashEmpty(title,sub){return `<div class="h-empty dash-empty"><b>${title}</b><span>${sub}</span></div>`}
const dashHas=arrs=>arrs.some(a=>(a||[]).some(v=>Math.abs(+v||0)>0.005));
function barChart(labels,series,opts){
  opts=opts||{};
  const w=620,h=opts.height||210,padL=46,padR=8,padT=16,padB=26;
  const all=series.flatMap(s=>s.data);
  const max=niceMax(Math.max(1,...all));
  const gw=(w-padL-padR)/labels.length;
  const bw=Math.min(26,(gw*0.62)/series.length);
  let g='';
  for(let i=0;i<=3;i++){
    const y=padT+(h-padT-padB)*(i/3);
    g+=`<line x1="${padL}" x2="${w-padR}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.07)" stroke-width="1"/>`;
    g+=`<text x="${padL-7}" y="${y+3}" text-anchor="end" font-size="9" fill="rgba(233,242,239,.45)" style="direction:ltr">${axisTick(max*(1-i/3))}</text>`;
  }
  labels.forEach((lb,i)=>{
    const cx=padL+gw*i+gw/2;
    series.forEach((s,si)=>{
      const v=s.data[i]||0;
      const bh=Math.max(v>0?2:0,(h-padT-padB)*(v/max));
      const x=cx-(bw*series.length)/2+bw*si;
      g+=`<rect x="${x}" y="${h-padB-bh}" width="${bw-3}" height="${bh}" rx="3" fill="${s.color}" opacity=".92"><title>${esc2(lb)} · ${esc2(s.name)}: ${fmtNum(v)}</title></rect>`;
    });
    g+=`<text x="${cx}" y="${h-8}" text-anchor="middle" font-size="9.5" fill="rgba(233,242,239,.4)" font-weight="700">${esc2(lb)}</text>`;
  });
  return svgWrap(g,w,h);
}
/* line/area chart: series=[{name,color,data:[]}] */
function lineChart(labels,series,opts){
  opts=opts||{};
  const mini=!!opts.mini;
  const w=620,h=opts.height||190;
  const padL=mini?6:46,padR=mini?6:8,padT=mini?8:16,padB=mini?8:24;
  const all=series.flatMap(s=>s.data);
  const max=niceMax(Math.max(1,...all));
  const stepX=(w-padL-padR)/Math.max(1,labels.length-1);
  let g='';
  if(!mini)for(let i=0;i<=3;i++){
    const y=padT+(h-padT-padB)*(i/3);
    g+=`<line x1="${padL}" x2="${w-padR}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.07)"/>`;
    g+=`<text x="${padL-7}" y="${y+3}" text-anchor="end" font-size="9" fill="rgba(233,242,239,.45)" style="direction:ltr">${axisTick(max*(1-i/3))}</text>`;
  }
  series.forEach((s,si)=>{
    const pts=s.data.map((v,i)=>[padL+stepX*i,h-padB-(h-padT-padB)*(v/max)]);
    const d=pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
    const area=d+` L ${padL+stepX*(s.data.length-1)} ${h-padB} L ${padL} ${h-padB} Z`;
    g+=`<path d="${area}" fill="${s.color}" opacity="${mini?'.22':'.09'}"/>`;
    g+=`<path d="${d}" pathLength="1000" fill="none" stroke="${s.color}" stroke-width="${mini?2.8:2.2}" stroke-linejoin="round" stroke-linecap="round"/>`;
    if(!mini)pts.forEach((p,i)=>{g+=`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6" fill="#05100d" stroke="${s.color}" stroke-width="1.8"><title>${esc2(labels[i])} · ${esc2(s.name)}: ${fmtNum(s.data[i])}</title></circle>`});
    else g+=`<circle cx="${pts[pts.length-1][0].toFixed(1)}" cy="${pts[pts.length-1][1].toFixed(1)}" r="4" fill="#05100d" stroke="${s.color}" stroke-width="2.6"/>`;
  });
  if(!mini)labels.forEach((lb,i)=>g+=`<text x="${padL+stepX*i}" y="${h-7}" text-anchor="middle" font-size="9.5" fill="rgba(233,242,239,.4)" font-weight="700">${esc2(lb)}</text>`);
  return svgWrap(g,w,h);
}
function donut(parts,opts){
  opts=opts||{};
  const size=opts.size||150,r=size/2-8,cx=size/2,cy=size/2;
  const total=parts.reduce((s,p)=>s+(+p.v||0),0)||1;
  let a=-Math.PI/2,g='';
  /* حلقة رمادية تحت الدونات: الدفتر الفاضي يفضل شكله دونات، مش دايرة فاضية */
  if(opts.track)g+=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,.10)" stroke-width="18"/>`;
  parts.forEach((p,i)=>{
    const ang=(+p.v||0)/total*Math.PI*2;
    const x1=cx+r*Math.cos(a),y1=cy+r*Math.sin(a),x2=cx+r*Math.cos(a+ang),y2=cy+r*Math.sin(a+ang);
    const large=ang>Math.PI?1:0;
    if(p.v>0){
      if((+p.v||0)/total>0.999)g+=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${p.color||PALETTE[i%PALETTE.length]}" opacity=".92"><title>${esc2(p.k)}: ${fmtNum(p.v)}</title></circle>`;
      else g+=`<path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${p.color||PALETTE[i%PALETTE.length]}" opacity=".92"><title>${esc2(p.k)}: ${fmtNum(p.v)}</title></path>`;
    }
    a+=ang;
  });
  g+=`<circle cx="${cx}" cy="${cy}" r="${r*0.6}" fill="#0a1a16"/>`;
  return svgWrap(g,size,size);
}

/* ---------- ledger helpers shared by dashboard & reports ---------- */
function monthsBack(n){
  const out=[],now=new Date();
  for(let i=n-1;i>=0;i--){
    const d=new Date(now.getFullYear(),now.getMonth()-i,1);
    out.push({y:d.getFullYear(),m:d.getMonth(),key:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`,label:monthLabel(d.getMonth())});
  }
  return out;
}
const inMonth=(dt,key)=>String(dt||'').slice(0,7)===key;

/* sales/purchase by month */
/* both charts read the posted entries, so returns, asset purchases, payroll and
   transfers are in the picture instead of missing from it */
function monthlyTotals(n){
  const ms=monthsBack(n||6);
  if(typeof lfByMonth==='function'){
    const f=lfByMonth(n||6);
    return {labels:f.labels,sales:f.sales,purch:f.purch,keys:f.keys};
  }
  const sales=ms.map(x=>sum(db.salesInvoices.filter(r=>inMonth(r.dt,x.key)),'total'));
  const purch=ms.map(x=>sum(db.purInvoices.filter(r=>inMonth(r.dt,x.key)),'total'));
  return {labels:ms.map(x=>x.label),sales,purch,keys:ms.map(x=>x.key)};
}
function cashByMonth(n){
  const ms=monthsBack(n||6);
  if(typeof lfCashFlow==='function'){
    const rows=lfCashFlow('','').rows;
    const inn=ms.map(x=>Math.round(rows.filter(r=>lfMonth(r.dt)===x.key&&r.amt>0).reduce((s,r)=>s+r.amt,0)*100)/100);
    const out=ms.map(x=>Math.round(-rows.filter(r=>lfMonth(r.dt)===x.key&&r.amt<0).reduce((s,r)=>s+r.amt,0)*100)/100);
    return {labels:ms.map(x=>x.label),inn,out};
  }
  const inn=ms.map(x=>sum(db.collections.filter(r=>inMonth(r.dt,x.key)),'amt')+sum(db.revVouchers.filter(r=>inMonth(r.dt,x.key)),'amt'));
  const out=ms.map(x=>sum(db.payments.filter(r=>inMonth(r.dt,x.key)),'amt')+sum(db.expVouchers.filter(r=>inMonth(r.dt,x.key)),'amt'));
  return {labels:ms.map(x=>x.label),inn,out};
}
/* outstanding per invoice with FIFO allocation of unallocated receipts */
function creditInvoices(){
  return db.salesInvoices.filter(i=>i.pay==='آجل'||(+i.total||0)>(+i.paid||0));
}
function allocatedTo(cust){
  const map={};
  (db.collections||[]).filter(c=>c.cust===cust).forEach(c=>{
    if(Array.isArray(c.alloc)){c.alloc.forEach(a=>{map[a.inv]=(map[a.inv]||0)+(+a.amt||0)})}
    else map['__free']=(map['__free']||0)+(+c.amt||0);
  });
  return map;
}
function partnerOutstanding(cust){
  const map=allocatedTo(cust);
  let free=map['__free']||0;
  const invs=db.salesInvoices.filter(i=>i.cust===cust).slice().sort((a,b)=>String(a.dt).localeCompare(String(b.dt)));
  const rows=invs.map(i=>{
    const total=+i.total||0, direct=map[i.id]||0, paid=+i.paid||0;
    let applied=direct+paid;
    if(free>0&&i.pay==='آجل'){const need=Math.max(0,total-applied);const take=Math.min(need,free);applied+=take;free-=take}
    return {inv:i,total,paid:applied,open:Math.max(0,total-applied)};
  });
  return {rows,credit:free};
}
/* the donut under the receivables KPI must agree with the KPI itself, so it is
   built from the same open documents and netted the same way: credit notes come
   off the newest amounts first, exactly as the aging report does */
function agingBuckets(){
  const buckets=[0,0,0,0]; // 0-30,31-60,61-90,90+
  try{
    const now=new Date();
    const rows=settlementOutstanding().filter(r=>DOCS[r.doc.type].side==='sales');
    const notes={};
    docsOf('credit').forEach(n=>{if(n.status==='draft'||n.status==='cancelled')return;
      notes[n.partner]=(notes[n.partner]||0)+(+n.total||0)});
    /* an applied advance and an untied receipt reduce the same balance, so the
       donut is netted the same way the KPI and the control account are */
    db.customers.forEach(c=>{
      const off=lfAdvancesApplied(c.name)+lfUnallocated(c.name,'sales');
      if(off>0.005)notes[c.name]=(notes[c.name]||0)+off;
    });
    const per={};
    rows.forEach(r=>{const p=r.doc.partner;per[p]=per[p]||[];per[p].push(r)});
    Object.keys(per).forEach(p=>{
      let off=notes[p]||0;
      per[p].sort((a,b)=>String(b.doc.date).localeCompare(String(a.doc.date))).forEach(r=>{
        let open=r.open;
        if(off>0){const take=Math.min(open,off);open-=take;off-=take}
        if(open<=0.5)return;
        const days=Math.floor((now-new Date(r.doc.due||r.doc.date))/86400000);
        const ix=days<=30?0:days<=60?1:days<=90?2:3;
        buckets[ix]+=open;
      });
    });
    return buckets.map(b=>Math.round(b*100)/100);
  }catch(e){
    const b=[0,0,0,0];
    db.customers.forEach(c=>{const {rows}=partnerOutstanding(c.name);
      rows.forEach(r=>{if(r.open<=0.5)return;const days=Math.floor((new Date()-new Date(r.inv.dt))/86400000);
        b[days<=30?0:days<=60?1:days<=90?2:3]+=r.open})});
    return b;
  }
}
function payablesBuckets(){
  const buckets=[0,0,0,0],now=new Date();
  db.vendors.forEach(v=>{
    const bills=db.purInvoices.filter(i=>i.vnd===v.name);
    const paid=sum(db.payments.filter(p=>p.vnd===v.name),'amt');
    let free=paid;
    bills.slice().sort((a,b)=>String(a.dt).localeCompare(String(b.dt))).forEach(b=>{
      let open=+b.total||0;
      const direct=+b.paid||0; open-=direct;
      if(free>0){const take=Math.min(open,free);open-=take;free-=take}
      if(open>0.5){
        const days=Math.floor((now-new Date(b.dt))/86400000);
        buckets[days<=30?0:days<=60?1:days<=90?2:3]+=open;
      }
    });
  });
  return buckets;
}
function cashTotal(){return sum(db.channels,'balance')}
/* cost only: a stock figure that falls back to the selling price overstates what
   the owner owns, and he feels robbed the day he sells it. Items with no cost
   are counted and said out loud rather than priced at retail. */
function stockValue(){return (typeof lfStockAtCost==='function'?lfStockAtCost().value:db.items.reduce((s,i)=>s+(+i.qty||0)*(+(i.cost||0)),0))}
function stockNoCost(){return (typeof lfStockAtCost==='function'?lfStockAtCost().noCost:0)}
/* the dashboard reads the same documents the statements read: an invoice paid
   at the counter is not owed, and a credit note reduces what is left. The
   legacy per-line collections it used to sum carry no returns, which is how the
   dashboard ended up telling a different story from the statement. */
function receivablesTotal(){ return lfTotalOpen('sales')||0 }
function payablesTotal(){ return lfTotalOpen('purchase')||0 }

/* ---------- the dashboard ---------- */
/* ---------- «ابدأ من هنا»: تلات خطوات بس، وبتختفي أول ما يبقى فيه بيانات ---------- */
function emptyStart(){
  try{
    const items=(db.items||[]).length;
    const docs=((db.purInvoices||[]).length+(db.salesInvoices||[]).length+(db.docs||[]).length);
    if(items>0||docs>0)return '';
    const step=(n,title,sub,label,fn)=>`<div class="sh-step">
        <span class="sh-n">${n}</span>
        <div class="sh-tx"><b>${esc2(title)}</b><span>${esc2(sub)}</span></div>
        <button class="btn sec sh-btn" onclick="${fn}">${esc2(label)}</button></div>`;
    return `<div class="card start-here">
      <div class="sh-h"><h3>🚀 ${T('ابدأ من هنا','Start here')}</h3>
        <span class="cmuted">${T('تلات خطوات والنظام يبقى شغال','three steps and you are running')}</span></div>
      ${step(1,T('عرّف صنف','Add an item'),T('الكود والاسم وسعر البيع — الباقي بعدين','code, name and selling price; the rest later'),T('افتح الأصناف','Open items'),"go('inv','it')")}
      ${step(2,T('سجّل أول فاتورة شراء','Record your first purchase'),T('عشان المخزون يبقى فيه رصيد','so the stock has a balance'),T('فاتورة مشتريات','Purchase invoice'),"go('pur','pi')")}
      ${step(3,T('اعمل أول فاتورة بيع','Make your first sale'),T('من الأصناف اللي عندك','from the items you added'),T('فاتورة مبيعات','Sales invoice'),"go('sales','si')")}
      <div class="cmuted sh-foot">${T('الشاشة دي بتختفي لوحدها أول ما يبقى عندك أصناف أو فواتير.','This block disappears on its own once you have items or invoices.')}</div>
    </div>`;
  }catch(e){return ''}
}

function dashHome(){
  const main=$1('#main');
  const mt=monthlyTotals(6), cf=cashByMonth(6);
  const thisKey=monthsBack(1)[0].key, prevKey=monthsBack(2)[0].key;
  /* the same figures the income statement and the charts show: revenue net of
     VAT and of returns, purchases net of debit notes and of VAT. The old numbers
     were VAT-inclusive invoice totals with returns left out. */
  const byM=(typeof lfByMonth==='function')?lfByMonth(24):null;
  const atM=(arr,key)=>{if(!byM)return null;const i=byM.keys.indexOf(key);return i<0?0:arr[i]};
  const salesNow=(byM?(atM(byM.sales,thisKey)||0):sum(db.salesInvoices.filter(r=>inMonth(r.dt,thisKey)),'total'));
  const purNow=(byM?(atM(byM.purch,thisKey)||0):sum(db.purInvoices.filter(r=>inMonth(r.dt,thisKey)),'total'));
  /* the comparison is month to date against the same days of last month, not a
     part month against a whole one: twelve days of December against all of
     November reads as a collapse that never happened */
  const mtd=(()=>{
    const t=new Date(), y=t.getFullYear(), m=t.getMonth();
    const pad=n=>String(n).padStart(2,'0');
    const day=t.getDate();
    const thisFrom=y+'-'+pad(m+1)+'-01', thisTo=t.toISOString().slice(0,10);
    const pm=new Date(y,m-1,1);
    const pmDays=new Date(y,m,0).getDate(), upto=Math.min(day,pmDays);
    const prevFrom=pm.getFullYear()+'-'+pad(pm.getMonth()+1)+'-01';
    const prevTo=pm.getFullYear()+'-'+pad(pm.getMonth()+1)+'-'+pad(upto);
    const rev=(from,to)=>{try{return lfPnl(from,to).totalRevenue}catch(e){return 0}};
    const pur=(from,to)=>{try{return lfPurchasesPosted(from,to)}catch(e){return 0}};
    return {salesNow:Math.round(rev(thisFrom,thisTo)*100)/100,salesPrev:Math.round(rev(prevFrom,prevTo)*100)/100,
      purNow:Math.round(pur(thisFrom,thisTo)*100)/100,purPrev:Math.round(pur(prevFrom,prevTo)*100)/100,
      days:day,prevDays:upto};
  })();
  const delta=(a,b)=>b>0?((a-b)/b*100):null;
  const dS=delta(mtd.salesNow,mtd.salesPrev), dP=delta(mtd.purNow,mtd.purPrev);
  const cmpLab=T('مقابل نفس الأيام من الشهر السابق','vs the same days last month');
  /* nothing to compare against is said plainly instead of shown as 100% */
  const chip=(v,invert)=>{
    if(v==null)return `<span class="delta">${T('أول شهر فيه حركة','first month with movement')}</span>`;
    const good=invert?v<=0:v>=0;
    return `<span class="${good?'up':'down'}">${v>=0?'▲':'▼'} ${fmtNum(Math.abs(v),1)}%</span>`;
  };
  const recv=receivablesTotal(), pay=payablesTotal();
  const ag=agingBuckets();
  const low=db.items.filter(i=>(+i.qty||0)<=(+i.min||+S().lowStock||0));
  /* open invoices past their due date, counted once per document */
  const overdue=(()=>{
    try{
      const now=new Date();
      return settlementOutstanding().filter(r=>DOCS[r.doc.type].side==='sales').filter(r=>{
        const due=r.doc.due||r.doc.date; /* the due date already includes the terms */
        return (now-new Date(due))/86400000>0;
      }).length;
    }catch(e){return 0}
  })();
  const recent=[].concat(
    db.salesInvoices.map(r=>({...r,_k:'sales',_l:T('فاتورة مبيعات','Sales invoice'),_ic:'🧮',_mod:'sales',_tab:'si'})),
    db.purInvoices.map(r=>({...r,_k:'pur',_l:T('فاتورة مشتريات','Vendor bill'),_ic:'🧾',_mod:'pur',_tab:'pi'})),
    db.collections.map(r=>({...r,id:r.id||'',_k:'col',_l:T('سند تحصيل','Receipt'),_ic:'💰',_mod:'sales',_tab:'col'})),
    db.payments.map(r=>({...r,_k:'pay',_l:T('سند دفع','Payment'),_ic:'💳',_mod:'pur',_tab:'pay'}))
  ).sort((a,b)=>String(b.dt||'').localeCompare(String(a.dt||''))).slice(0,7);

  /* what each customer was actually invoiced, from the documents: the old
     per-line rows counted a three-line invoice three times */
  const topCust=db.customers.map(c=>({n:c.name,v:(lfPartyDocs(c.name,'sales')||{}).invoiced||0}))
    .sort((a,b)=>b.v-a.v).slice(0,5);
  const topMax=Math.max(1,...topCust.map(x=>x.v));
  const trial=(()=>{try{return licState()}catch(e){return {mode:'none'}}})();

  /* تاريخ واحد بلاتيني زي الورقة: «٢٦ ديسمبر ٢٠٢٦» كان بيخلي الشاشة والطباعة
     بشكلين مختلفين لنفس اليوم. */
  const dLabel=(()=>{ try{ const d=new Date();
    const wd=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'][d.getDay()];
    const mo=(typeof MONTHS_AR!=='undefined')?MONTHS_AR[d.getMonth()]:String(d.getMonth()+1);
    return LANG==='en'?d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
      :(wd+'، '+d.getDate()+' '+mo+' '+d.getFullYear());
  }catch(e){ return '' } })();
  /* أول يوم في دفتر فاضي: سطر واحد يقول الخطوة الجاية بدل شبكة أصفار.
     خطوة واحدة بس — مش شرح في كل شاشة. */
  const firstStep=(()=>{
    try{
      /* دفتر ديمو فاضي: المثال هو الخطوة الأولى — مش خطوتين بيتنافسوا */
      if(window.__demoTenant===true&&typeof demoBookEmpty==='function'&&demoBookEmpty())return null;
      const hasItems=(db.items||[]).length>0, hasCust=(db.customers||[]).length>0, hasDocs=(db.docs||[]).length>0;
      if(hasItems&&hasCust&&hasDocs)return null;
      if(!hasItems)return {t:T('ابدأ بصنفك الأول — كل فاتورة بتحتاج صنف','Start with your first product - every invoice needs one'),b:T('افتح الأصناف','Open products'),fn:"go('inv','it')"};
      if(!hasCust)return {t:T('أضف عميلك الأول','Add your first customer'),b:T('افتح العملاء','Open customers'),fn:"go('sales','cu')"};
      return {t:T('اعمل أول فاتورة','Make your first invoice'),b:T('فاتورة مبيعات','Sales invoice'),fn:"go('sales','si')"};
    }catch(e){return null}
  })();
  /* آخر نسخة على جهاز العميل: الرقم اللي بيخلي النسخ تحصل فعلاً. بعد ٧ أيام
     اللافتة تبقى تحذير بلون مختلف، ومش بتختفي لحد ما يعمل نسخة. */
  const bkLine=(()=>{
    try{
      if(typeof DEMO!=='undefined'&&DEMO)return '';
      const last=(()=>{ try{ return localStorage.getItem(typeof bkExportKey==='function'?bkExportKey():'tantawe_last_export_local') }catch(e){ return null } })();
      const snaps=(typeof snapList==='function')?snapList():[];
      const snapAt=snaps.length?(snaps[0].date||''):'';
      const cand=[last?String(last).slice(0,10):'',snapAt].filter(Boolean).sort();
      const newest=cand.length?cand[cand.length-1]:'';
      if(!newest)return `<div class="card tight" style="border-color:var(--warn);display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <b style="font-size:12.8px;color:var(--warn)">${T('مفيش نسخة على جهازك لسه — النسخ التلقائية في المتصفح بتروح لو المتصفح اتمسح.','No copy on your device yet - the automatic copies live in the browser and go with it.')}</b>
        <button class="btn sm" onclick="snapDownloadNow()">${T('نزّل نسخة دلوقتي','Download a copy now')}</button></div>`;
      const days=Math.floor((Date.now()-new Date(newest+'T00:00:00').getTime())/86400000);
      const warn=days>=7;
      return `<div class="card tight" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;${warn?'border-color:var(--warn)':''}">
        <span style="font-size:12.8px;${warn?'color:var(--warn);font-weight:800':'color:var(--ink-2)'}">${warn?'⚠ ':''}${T('آخر نسخة على جهازك','Last copy on your device')}: <b>${esc2(typeof fmtDate==='function'?fmtDate(newest):newest)}</b>${days>0?' · '+T('بقالها ','after ')+days+' '+T('يوم','day(s)'):' · '+T('النهاردة','today')}</span>
        <button class="btn sec sm" onclick="snapDownloadNow()">${T('نزّل نسخة','Download a copy')}</button></div>`;
    }catch(e){ return '' }
  })();
  main.innerHTML=`
  ${bkLine}
  ${(typeof demoStartButton==='function')?demoStartButton():''}
  ${firstStep?`<div class="card tight" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
    <b style="font-size:13.5px">${esc2(firstStep.t)}</b>
    <button class="btn" onclick="${firstStep.fn}">${esc2(firstStep.b)}</button>
  </div>`:''}
  <div class="hero">
    <div class="h-l">
      <div class="h-kicker">${T('لوحة التحكم','Dashboard')} · ${esc2(dLabel)}</div>
      <h1>${T('أهلاً','Welcome')} ${esc2((userLabel()||'').split(' ')[0]||'')}</h1>
      <div class="h-sub">${T('مبيعات هذا الشهر','Sales this month')}</div>
      <div class="h-num"><span class="hero-num" data-to="${bookSettled()?Math.round(salesNow):''}"${bookSettled()?'':' data-pending="1"'}>${bookSettled()?fmtNum(Math.round(salesNow)):'—'}</span><small>${curSym()}</small></div>
      <div class="h-delta">${chip(dS)} ${dS==null?'':cmpLab}</div>
    </div>
    <div class="h-spark">${(()=>{
      /* سبارك لاين بنقطة أو اتنين بيرسم شكل مفلطح بيبان كأن الشاشة فاضية —
         بنحط جملة مفهومة بدلها لحد ما يبقى فيه ٣ شهور فيها حركة فعلاً */
      const vals=(mt.sales||[]).map(v=>+v||0);
      const live=vals.filter(v=>v>0).length;
      /* الدفتر الفاضي بيفضل فيه الجراف — خط على الصفر ومعاه سطر قصير،
         بدل بلوك «لسه مفيش اتجاه» اللي كان بيخلي الشكل ناقص */
      return lineChart(mt.labels,[{name:T('مبيعات','Sales'),color:'#3fe0a4',data:mt.sales}],{height:112,mini:true});
    })()}</div>
    <div class="h-acts">
      <button class="btn" onclick="go('sales','si')">${icon('plus')} ${T('فاتورة مبيعات','New invoice')}</button>
      <button class="btn sec" onclick="go('pur','pi')">${T('فاتورة مشتريات','New bill')}</button>
      <button class="btn sec" onclick="openPalette()">${T('كل الشاشات','All screens')}</button>
    </div>
  </div>

  ${trial.mode==='trial'&&trial.daysLeft<=5?`<div class="lic-note">⏳ <b>${T('فاضل','')} ${trial.daysLeft} ${T('يوم','days left')}</b> ${T('في تجربة نشاطك. بياناتك محفوظة على جهازك.','in your trial. Your data stays on your device.')}</div>`:''}

  <div class="kpis">
    <div class="kpi"><span class="k-ic">${icon('cart')}</span><small>${T('مبيعات هذا الشهر','Sales this month')}</small><b>${money2(salesNow)}</b>
      <span class="delta">${chip(dS)} ${dS==null?'':cmpLab}</span></div>
    <div class="kpi"><span class="k-ic">${icon('truck')}</span><small>${T('مشتريات هذا الشهر','Purchases this month')}</small><b>${money2(purNow)}</b>
      <span class="delta">${chip(dP,true)} ${dP==null?'':cmpLab}</span></div>
    <div class="kpi"><span class="k-ic">${icon('wallet')}</span><small>${T('النقدية والبنوك','Cash & banks')}</small><b>${money2(cashTotal())}</b>
      <span class="delta">${db.channels.length} ${T('حساب','accounts')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--info-soft)">${icon('inbox')}</span><small>${T('مستحقات عند العملاء','Receivables')}</small><b>${money2(recv)}</b>
      <span class="delta ${overdue?'down':''}">${overdue?overdue+' '+T('فاتورة متأخرة','overdue invoices'):T('لا متأخرات','nothing overdue')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--warn-soft)">${icon('receipt')}</span><small>${T('مستحق للموردين','Payables')}</small><b>${money2(pay)}</b>
      <span class="delta">${db.vendors.length} ${T('مورد','suppliers')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--ok-soft)">${icon('box')}</span><small>${T('قيمة المخزون','Inventory value')}</small><b>${money2(stockValue())}</b>
      <span class="delta ${low.length?'down':''}">${low.length?low.length+' '+T('صنف تحت حد الطلب','below reorder'):T('كل الأصناف متوفرة','all stocked')}</span></div>
  </div>

  <div class="grid2">
    <div class="card">
      <div class="card-h"><h3>${T('المبيعات والمشتريات','Sales & purchases')}</h3><span class="sub">${T('آخر 6 أشهر','last 6 months')}</span><span class="sp"></span>
        <span class="badge brand dot">${T('مبيعات','Sales')}</span><span class="badge dot">${T('مشتريات','Purchases')}</span></div>
      <div style="height:215px">${barChart(mt.labels,[{name:T('مبيعات','Sales'),color:'#3fe0a4',data:mt.sales},{name:T('مشتريات','Purchases'),color:'#37bdf8',data:mt.purch}])}</div>
      ${dashHas([mt.sales,mt.purch])?'':`<div class="cmuted" style="font-size:11.5px;margin-top:6px">${T('الشهور فاضية لحد أول فاتورة — الرسم بيتملي لوحده.','Months stay empty until the first invoice; the chart fills itself.')}</div>`}
    </div>
    <div class="card">
      <div class="card-h"><h3>${T('أعمار المستحقات','Receivables aging')}</h3><span class="sp"></span><span class="sub">${money2(recv)}</span></div>
      ${(()=>{const anyAg=dashHas([ag]);return `<div style="display:flex;gap:14px;align-items:center">
        <div style="width:150px;height:150px;flex:0 0 150px">${donut([{k:'0-30',v:ag[0],color:'#3fe0a4'},{k:'31-60',v:ag[1],color:'#8fe3c8'},{k:'61-90',v:ag[2],color:'#ffc266'},{k:'90+',v:ag[3],color:'#ff8072'}],{track:!anyAg})}</div>
        <div style="flex:1;display:grid;gap:7px">
          ${[['0-30','#3fe0a4',ag[0]],['31-60','#8fe3c8',ag[1]],['61-90','#ffc266',ag[2]],['90+','#ff8072',ag[3]]].map(([lb,c,v])=>
            `<div data-viz="1" style="display:flex;align-items:center;gap:8px;font-size:12px">
              <span style="width:9px;height:9px;border-radius:99px;background:${c}"></span>
              <span style="color:var(--muted);font-weight:800;min-width:44px">${lb}</span>
              <b class="mono" style="margin-inline-start:auto">${money2(v)}</b></div>`).join('')}
          ${anyAg?'':`<div class="cmuted" style="font-size:11.5px">${T('مفيش مستحقات دلوقتي — الأرقام بتتملي أول ما تتسجل فاتورة آجلة.','Nothing outstanding yet — these fill in with the first credit invoice.')}</div>`}
        </div>
      </div>`})()}
      <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line-2);display:flex;gap:8px">
        <button class="btn sec sm" onclick="go('rep','r1')">${T('كشف العملاء','Customer statement')}</button>
        <button class="btn sec sm" onclick="go('rep','age')">${T('تقرير الأعمار','Aging report')}</button>
      </div>
    </div>
  </div>

  <div class="grid2">
    <div class="card">
      <div class="card-h"><h3>${T('الحركة النقدية','Cash movement')}</h3><span class="sub">${T('داخل وخارج','in & out')}</span><span class="sp"></span>
        <span class="badge ok dot">${T('داخل','In')}</span><span class="badge bad dot">${T('خارج','Out')}</span></div>
      <div style="height:190px">${lineChart(cf.labels,[{name:T('داخل','In'),color:'#3fe0a4',data:cf.inn},{name:T('خارج','Out'),color:'#ff8072',data:cf.out}])}</div>
      ${dashHas([cf.inn,cf.out])?'':`<div class="cmuted" style="font-size:11.5px;margin-top:6px">${T('مفيش تحصيل ولا دفع لسه — الخطين على الصفر لحد أول حركة.','No receipts or payments yet; both lines sit at zero until the first one.')}</div>`}
    </div>
    <div class="card">
      <div class="card-h"><h3>${T('أكبر العملاء','Top customers')}</h3><span class="sp"></span><button class="link-btn" onclick="go('sales','cu')">${T('الكل','All')}</button></div>
      ${topCust.map((c,i)=>`<div style="margin-bottom:9px">
        <div style="display:flex;gap:8px;font-size:12.3px;margin-bottom:4px"><b style="font-weight:700">${esc2(c.n)}</b><span class="mono" style="margin-inline-start:auto;color:var(--muted)">${money2(c.v)}</span></div>
        <div style="height:6px;border-radius:9px;background:var(--paper-2);overflow:hidden"><div style="width:${Math.max(3,(c.v/topMax*100)).toFixed(1)}%;height:100%;border-radius:9px;background:${PALETTE[i%PALETTE.length]}"></div></div>
      </div>`).join('')||[0,1,2,3].map(()=>`<div style="margin-bottom:9px">
        <div style="display:flex;gap:8px;font-size:12.3px;margin-bottom:4px"><b style="font-weight:700;color:var(--muted)">—</b><span class="mono" style="margin-inline-start:auto;color:var(--muted)">${money2(0)}</span></div>
        <div style="height:6px;border-radius:9px;background:var(--paper-2);overflow:hidden"><div style="width:3%;height:100%;border-radius:9px;background:rgba(255,255,255,.14)"></div></div>
      </div>`).join('')+`<div class="cmuted" style="font-size:11.5px">${T('أول عميل بيفوتر هيتكتب هنا بالترتيب.','Your first invoiced customer lands here, ranked.')}</div>`}
    </div>
  </div>

  <div class="grid2">
    <div class="card tight">
      <div class="card-h"><h3>${T('أحدث المستندات','Latest documents')}</h3><span class="sp"></span></div>
      <div class="table-wrap" style="border:0;border-radius:0">
        <table class="tbl compact"><thead><tr><th>${T('المستند','Document')}</th><th>${T('الطرف','Party')}</th><th>${T('التاريخ','Date')}</th><th style="text-align:end">${T('الإجمالي','Total')}</th></tr></thead>
        <tbody>${recent.map(r=>`<tr onclick="go('${r._mod}','${r._tab}')" style="cursor:pointer">
          <td><span style="margin-inline-end:6px">${r._ic}</span><b>${esc2(r.id||'—')}</b> <small style="color:var(--muted)">${esc2(r._l)}</small></td>
          <td>${esc2(r.cust||r.vnd||'—')}</td><td class="mono">${fmtDate(r.dt)}</td>
          <td class="num" style="text-align:end">${money2(r.total||r.amt||0)}</td></tr>`).join('')||`<tr><td colspan="4" class="empty">${T('لا مستندات بعد','No documents yet')}</td></tr>`}</tbody></table>
      </div>
    </div>
    <div class="card tight">
      <div class="card-h"><h3>${T('محتاج متابعة','Needs attention')}</h3><span class="sp"></span></div>
      <div style="padding:0 6px 8px">
        ${low.length?low.slice(0,4).map(i=>`<div class="gs-row" onclick="go('inv','it')"><div class="gi">${icon('alert')}</div><div class="gt"><b>${esc2(i.name)}</b><small>${T('الرصيد','Stock')} ${fmtNum(i.qty,0)} · ${T('حد الطلب','reorder')} ${fmtNum(i.min||S().lowStock,0)}</small></div></div>`).join(''):''}
        ${overdue?`<div class="gs-row" onclick="go('sales','si')"><div class="gi">${icon('clock')}</div><div class="gt"><b>${overdue} ${T('فاتورة متأخرة','overdue invoices')}</b><small>${money2(recv)} ${T('مستحقة','outstanding')}</small></div></div>`:''}
        ${!low.length&&!overdue?`<div class="empty">${T('كل حاجة تحت السيطرة','Everything is under control')}</div>`:''}
        <div class="gs-row" onclick="go('rep','age')"><div class="gi">${icon('chart')}</div><div class="gt"><b>${T('تقرير أعمار الديون','Aging report')}</b><small>${T('اعرف المتأخر عند كل عميل','see what is late per customer')}</small></div></div>
        <div class="gs-row" onclick="go('acc','tb')"><div class="gi">${icon('book')}</div><div class="gt"><b>${T('ميزان المراجعة','Trial balance')}</b><small>${T('تأكد إن الحسابات متوازنة','check the books balance')}</small></div></div>
      </div>
    </div>
  </div>
  ${emptyStart()}`;
  animateHero();
}

/* ---------- hero number ----------
   رقم البطل مابيرسمش رقم ناقص: لحد ما الدفتر يبقى جاهز بتظهر شرطة، وبعدها
   الرقم الحقيقي. والعد بيمشي من رقم حقيقي لرقم حقيقي. */
function bookSettled(){ try{ return !!window.__bookReady }catch(e){ return false } }
function animateHero(){
  const el=document.querySelector('.hero-num'); if(!el)return;
  if(el.getAttribute('data-pending')==='1')return;
  const to=+el.dataset.to||0;
  const prev=(typeof window.__heroLast==='number')?window.__heroLast:null;
  window.__heroLast=to;
  const reduced=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if(reduced||prev===null||prev===to){ el.textContent=fmtNum(to); return }
  const t0=performance.now(),dur=600;
  function step(t){
    const p=Math.min(1,(t-t0)/dur), e=1-Math.pow(1-p,3);
    const v=Math.round(prev+(to-prev)*e);
    el.textContent=fmtNum(v);
    if(p<1)requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
function heroSettle(){
  const el=document.querySelector('.hero-num'); if(!el)return;
  if(el.getAttribute('data-pending')!=='1'){ animateHero(); return }
  const to=+el.dataset.to;
  if(!isFinite(to))return;
  el.removeAttribute('data-pending');
  window.__heroLast=to;
  el.textContent=fmtNum(to);
}
setTimeout(animateHero,60);
