/* ============================================================
   One source for money figures: the posted entries.
   Every figure below is computed from db.journals, so it knows about
   returns, advances, asset purchases, payroll and anything else that
   reached the books. Document line lists know about none of that.
   Party balances stay on documents plus notes and applied advances,
   which is where the outstanding amount actually lives.
   ============================================================ */

const lfR2=n=>Math.round((+n||0)*100)/100;

function lfCashAccounts(){
  const names=new Set((db.channels||[]).map(c=>String(c.name||'')).filter(Boolean));
  /* the seeded cash and bank accounts count even if a box was renamed */
  names.add('الخزينة'); names.add('البنوك');
  return names;
}
function lfMonth(dt){ return String(dt||'').slice(0,7) }
function lfIn(dt,from,to){
  const d=String(dt||'').slice(0,10);
  if(from&&d<from)return false;
  if(to&&d>to)return false;
  return true;
}

/* the flat, normalised view of every posted line: it carries both the modern
   entries (lines[]) and the older voucher shape (dr/cr/amt), which is why
   everything here goes through it instead of reading j.lines directly */
function lfRows(){
  try{
    if(typeof ledgerFlat==='function')return ledgerFlat().map(r=>({dt:r.dt,ref:r.ref,acc:r.acc,
      dr:+r.dr||0,cr:+r.cr||0,entry:r.entry||r.ref,desc:r.desc||'',cc:r.cc||'',br:r.br||''}));
  }catch(e){}
  return [];
}

/* the net movement of one ledger account, credit-positive, the way a balance
   sheet reads it */
function lfPosted(acc,from,to){
  try{ return lfR2(-accTotalsRange(acc,from||'',''||to||'').net) }catch(e){ return 0 }
}

/* money in and out of the cash and bank accounts, with the reason it moved,
   taken from the other side of the same entry */
function lfCashFlow(from,to){
  const cash=lfCashAccounts();
  const all=lfRows();
  const whyByEntry={};
  all.forEach(r=>{ if(!cash.has(r.acc)){whyByEntry[r.entry]=whyByEntry[r.entry]||r.acc} });
  /* moving money from the till to the bank is not a cash flow: every line of
     that entry is a cash account, so it is left out of the gross figures */
  const internal={};
  all.forEach(r=>{internal[r.entry]=internal[r.entry]!==false&&cash.has(r.acc)});
  const moves=all.filter(r=>lfIn(r.dt,from,to)&&cash.has(r.acc)&&!internal[r.entry]&&Math.abs(r.dr-r.cr)>0.005)
    .map(r=>({dt:r.dt,ref:r.ref,acc:r.acc,why:whyByEntry[r.entry]||r.desc||'',
      amt:Math.round((r.dr-r.cr)*100)/100}));
  const inn=Math.round(moves.filter(m=>m.amt>0).reduce((s,m)=>s+m.amt,0)*100)/100;
  const out=Math.round(-moves.filter(m=>m.amt<0).reduce((s,m)=>s+m.amt,0)*100)/100;
  const byWhy={};
  moves.forEach(m=>{const k=m.why||'';byWhy[k]=Math.round(((byWhy[k]||0)+m.amt)*100)/100});
  return {inn,out,net:Math.round((inn-out)*100)/100,rows:moves,byWhy};
}

/* which document each posted entry came from, so a figure can be limited to
   the purchases the books actually carry instead of a list of typed rows */
function lfDocTypeOfEntry(){
  const docOf={},byRef={},typeOf={};
  (db.journals||[]).forEach(j=>{ if(j&&j.doc)docOf[j.id]=j.doc; if(j&&j.ref)byRef[j.id]=j.ref });
  (db.docs||[]).forEach(d=>{ typeOf[d.id]=d.type; if(d.no)typeOf[d.no]=d.type });
  const out={};
  Object.keys(docOf).forEach(id=>{ out[id]=typeOf[docOf[id]]||typeOf[byRef[id]]||'' });
  Object.keys(byRef).forEach(id=>{ if(!out[id])out[id]=typeOf[byRef[id]]||'' });
  return out;
}

/* what was bought: the inventory the bills brought in, less the purchase
   returns that took it back out. From the posted lines, so a bill that was
   never confirmed is not in it and a return is already netted off */
function lfPurchasesPosted(from,to){
  const type=lfDocTypeOfEntry();
  let v=0;
  lfRows().forEach(r=>{
    if(r.acc!==ACC.inv)return;
    if(!lfIn(r.dt,from,to))return;
    const t=type[r.entry];
    if(t==='bill'||t==='receipt')v+=r.dr;
    else if(t==='debit')v-=r.cr;
  });
  return lfR2(v);
}

/* revenue and purchases by month, from the entries, so returns are already net */
function lfByMonth(n){
  const ms=(typeof monthsBack==='function')?monthsBack(n||6):[];
  const rev=ms.map(()=>0), pur=ms.map(()=>0);
  const idx={}; ms.forEach((x,i)=>idx[x.key]=i);
  const type=lfDocTypeOfEntry();
  lfRows().forEach(r=>{
    const k=lfMonth(r.dt); if(!(k in idx))return;
    if(r.acc==='إيرادات المبيعات'){rev[idx[k]]+=r.cr-r.dr;return}
    if(r.acc!==ACC.inv)return;
    /* purchases are the inventory the purchase documents brought in (a bill,
       or a goods receipt when the goods arrived before the bill) and the
       returns took back. Not the movement in the inventory account: that also
       carries cost of sales and stock counts */
    const t=type[r.entry];
    if(t==='bill'||t==='receipt')pur[idx[k]]+=r.dr;
    else if(t==='debit')pur[idx[k]]-=r.cr;
  });
  return {labels:ms.map(x=>x.label),sales:rev.map(v=>lfR2(v)),
    purch:pur.map(v=>lfR2(v)),keys:ms.map(x=>x.key)};
}

/* the period a statement starts on: the open fiscal year, because a profit
   figure with no period means "since the beginning of time" and reads wrong the
   moment a company has more than one year behind it */
/* السنة الافتراضية للتقرير: السنة المفتوحة لو فيها حركة. بعد إقفال سنة، السنة
   الجديدة بتبقى مفتوحة وفاضية، وكانت التقارير بتفتح عليها وتوري أصفار —
   والعميل يحسب إن شغله راح. لو المفتوحة فاضية بنروح لآخر سنة فيها حركة. */
function lfYearHasMove(f){
  try{
    const from=String(f.from||'').slice(0,10), to=String(f.to||'').slice(0,10);
    if(!from||!to)return false;
    return (db.journals||[]).some(j=>{
      if(!j||j.status==='draft')return false;
      if(/^(REV-)?(CLOSE|OPEN)-/.test(String(j.ref||'')))return false;
      const d=String(j.dt||'').slice(0,10);
      return d>=from&&d<=to;
    });
  }catch(e){return false}
}
function lfFiscalYear(){
  const list=(db.fiscalYears||[]);
  const open=list.find(x=>x.st==='مفتوحة');
  const withMove=list.filter(lfYearHasMove).sort((a,b)=>String(b.to||'').localeCompare(String(a.to||'')));
  const fy=(open&&(lfYearHasMove(open)||!withMove.length))?open:(withMove[0]||open||list[list.length-1]);
  if(fy&&(fy.from||fy.to))return {from:fy.from||'',to:fy.to||'',name:fy.name||''};
  /* مفيش سنة مسجلة؟ نستخدم «بداية السنة المالية» من الإعدادات العامة */
  let start='';
  try{ start=String((S().fyStart)||'').slice(0,10) }catch(e){}
  if(/^\d{4}-\d{2}-\d{2}$/.test(start)){
    const d=new Date(start+'T12:00:00');
    const end=new Date(d.getFullYear()+1,d.getMonth(),d.getDate()-1);
    const iso=x=>x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');
    return {from:start,to:iso(end),name:T('السنة المالية (من الإعدادات)','Fiscal year (from settings)')};
  }
  return {from:'',to:'',name:''};
}

/* the income statement's numbers, once, so the printed report and the screen
   cannot disagree */
function lfPnl(from,to){
  const rev=[],cogs=[],opex=[];
  (db.coa||[]).filter(a=>a.type==='إيرادات'&&a.parent).forEach(a=>{
    const v=lfR2(-accTotalsRange(a.name,from||'',''||to||'',{noClose:true}).net);
    if(Math.abs(v)>0.01)rev.push({name:a.name,v});
  });
  const COGS=['تكلفة المشتريات','فروق جرد المخزون'];
  (db.coa||[]).filter(a=>a.type==='مصروفات'&&a.parent).forEach(a=>{
    const v=lfR2(accTotalsRange(a.name,from||'',''||to||'',{noClose:true}).net);
    if(Math.abs(v)<=0.01)return;
    (COGS.includes(a.name)?cogs:opex).push({name:a.name,v});
  });
  const sumv=a=>lfR2(a.reduce((s,x)=>s+x.v,0));
  const totalRevenue=sumv(rev),totalCost=sumv(cogs),totalOpex=sumv(opex);
  return {rev,cogs,opex,totalRevenue,totalCost,totalOpex,
    gross:lfR2(totalRevenue-totalCost),net:lfR2(totalRevenue-totalCost-totalOpex)};
}

/* money received from a party that was not tied to a document: it is already
   in the books as a credit on the party account, so a balance built from the
   open documents alone runs high by exactly this much */
function lfUnallocated(partner,side){
  try{
    const key=side==='sales'?'cust':'vnd';
    const setts=((side==='sales'?db.collections:db.payments)||[]).filter(s=>s[key]===partner);
    let free=0;
    setts.forEach(s=>{
      const alloc=(s.alloc||[]).reduce((x,a)=>x+(+a.amt||0),0);
      free+=(+s.amt||0)-alloc;
    });
    return lfR2(Math.max(0,free));
  }catch(e){return 0}
}

/* advances a party has already applied to their account: applying one posts a
   credit to the party account, so a balance built from documents alone runs
   high by exactly this much */
function lfAdvancesApplied(partner){
  try{
    return lfR2((db.custAdvances||[]).filter(a=>a.cust===partner)
      .reduce((s,a)=>s+(typeof advApplied==='function'?advApplied(a):0),0));
  }catch(e){return 0}
}

/* every figure on a party's account, from the documents that carry it */
function lfPartyDocs(partner,side){
  const sales=side==='sales', key=sales?'cust':'vnd';
  const docType=sales?'invoice':'bill', noteType=sales?'credit':'debit';
  const docs=(typeof docsOf==='function'?docsOf(docType):[])
    .filter(d=>d.partner===partner&&d.status!=='draft'&&d.status!=='cancelled');
  const notes=(typeof docsOf==='function'?docsOf(noteType):[])
    .filter(d=>d.partner===partner&&d.status!=='draft'&&d.status!=='cancelled');
  const setts=((sales?db.collections:db.payments)||[]).filter(s=>s[key]===partner);
  const invoiced=lfR2(docs.reduce((s,d)=>s+(+d.total||0),0));
  const collected=lfR2(setts.reduce((s,x)=>s+(+x.amt||0),0));
  const noted=lfR2(notes.reduce((s,d)=>s+(+d.total||0),0));
  const advanced=lfAdvancesApplied(partner), unallocated=lfUnallocated(partner,side);
  return {invoiced,collected,noted,advanced,unallocated,balance:lfPartyOpen(partner,side)};
}

/* what a party actually owes: open documents less notes and less the advances
   already applied, the same rule the statements and the aging report use */
/* كل مطابقات التقارير في مكان واحد، بنفس الحساب اللي التيست بيتأكد منه */
function lfTies(from,to){
  const R2=v=>Math.round((+v||0)*100)/100;
  const rows=(typeof lfRows==='function')?lfRows(from,to):[];
  const dr=R2(rows.reduce((s,r)=>s+(+r.dr||0),0)), cr=R2(rows.reduce((s,r)=>s+(+r.cr||0),0));
  const p=(typeof lfPnl==='function')?lfPnl(from||'',to||''):{net:0};
  const byType=t=>(typeof accByType==='function'?accByType(t):[]).filter(a=>a.parent);
  const rev=R2(byType('إيرادات').reduce((s,a)=>s-accTotalsRange(a.name,from||'',to||'').net,0));
  const exp=R2(byType('مصروفات').reduce((s,a)=>s+accTotalsRange(a.name,from||'',to||'').net,0));
  const plLedger=R2(rev-exp);
  const bal=t=>R2(byType(t).reduce((s,a)=>s+(t==='أصول'?accTotalsRange(a.name,'',to||'').net:-accTotalsRange(a.name,'',to||'').net),0));
  const ta=bal('أصول'), tl=bal('التزامات'), te=bal('حقوق ملكية'), pl=R2(p.net);
  const cashSet=new Set((db.channels||[]).map(c=>c.acc||'').filter(Boolean).concat(['الخزينة','البنوك']));
  const cashMove=R2(rows.filter(r=>cashSet.has(r.acc)).reduce((s,r)=>s+(+r.dr||0)-(+r.cr||0),0));
  const f=(typeof lfCashFlow==='function')?lfCashFlow(from||'',to||''):{net:0};
  return {
    tb:{ok:Math.abs(dr-cr)<0.01, diff:R2(dr-cr), what:T('مع القيود','with the entries')},
    is:{ok:Math.abs(pl-plLedger)<1, diff:R2(pl-plLedger), what:T('مع الأستاذ','with the ledger')},
    bs:{ok:Math.abs(ta-(tl+te+pl))<1, diff:R2(ta-(tl+te+pl)), what:T('الأصول = الالتزامات + الملكية','assets = liabilities + equity')},
    cf:{ok:Math.abs(f.net-cashMove)<1, diff:R2(f.net-cashMove), what:T('مع حركة النقد في الأستاذ','with cash movement in the ledger')}
  };
}
function lfPartyOpen(partner,side){
  try{
    const open=(typeof settlementOutstanding==='function'?settlementOutstanding():[])
      .filter(r=>DOCS[r.doc.type].side===side&&r.doc.partner===partner)
      .reduce((s,r)=>s+r.open,0);
    /* الإشعار المرتبط بفاتورة اتخصم جوه «متبقي» الفاتورة نفسها، فخصمه تاني
       هنا كان هيخصمه مرتين. اللي بيتخصم هنا الإشعار اللي مش مربوط بمستند. */
    /* الإشعار المربوط بفاتورة حيّة اتخصم جوه «متبقي» الفاتورة، فخصمه هنا تاني
       كان هيخصمه مرتين. اللي بيتخصم هنا: إشعار مش مربوط، أو مربوط بمستند
       ملغي/مسودة/مش موجود — ده مفيش فاتورة بتشيله، فلازم يتحسب على الطرف. */
    const noteType=side==='sales'?'credit':'debit';
    const liveNoteSource=(d)=>{
      if(!d.source)return false;
      const src=(db.docs||[]).find(x=>x&&(String(x.id)===String(d.source)||String(x.no)===String(d.source)));
      return !!(src&&src.status!=='draft'&&src.status!=='cancelled');
    };
    const notes=(typeof docsOf==='function'?docsOf(noteType):[])
      .filter(d=>d.partner===partner&&d.status!=='draft'&&d.status!=='cancelled'&&!liveNoteSource(d))
      .reduce((s,d)=>s+(+d.total||0),0);
    /* not clamped at zero: a party who has paid more than they owe carries a
       debit balance, and hiding it would break the tie to the control account */
    /* الرد النقدي بيقلّل الرصيد الدائن: من غيره العميل يقدر ياخد فلوسه
       مرتين، لأن الرصيد الدائن بيفضل زي ما هو بعد الرد */
    const refunds=(side==='sales')?((db.custRefunds||[]).filter(x=>x&&x.cust===partner).reduce((a,x)=>a+(+x.amt||0),0)):0;
    return lfR2(open-notes-lfAdvancesApplied(partner)-lfUnallocated(partner,side)+refunds);
  }catch(e){return null}
}
function lfTotalOpen(side){
  try{
    const open=(typeof settlementOutstanding==='function'?settlementOutstanding():[])
      .filter(r=>DOCS[r.doc.type].side===side).reduce((s,r)=>s+r.open,0);
    const noteType=side==='sales'?'credit':'debit';
    const liveSrc=(d)=>{ if(!d.source)return false; const src=(db.docs||[]).find(x=>x&&(String(x.id)===String(d.source)||String(x.no)===String(d.source))); return !!(src&&src.status!=='draft'&&src.status!=='cancelled'); };
    const notes=(typeof docsOf==='function'?docsOf(noteType):[])
      .filter(d=>d.status!=='draft'&&d.status!=='cancelled'&&!liveSrc(d)).reduce((s,d)=>s+(+d.total||0),0);
    const adv=((db.custAdvances||[]).filter(a=>side==='sales')
      .reduce((s,a)=>s+(typeof advApplied==='function'?advApplied(a):0),0));
    const key=side==='sales'?'cust':'vnd';
    const free=((side==='sales'?db.collections:db.payments)||[])
      .reduce((s,x)=>s+((+x.amt||0)-(x.alloc||[]).reduce((y,a)=>y+(+a.amt||0),0)),0);
    return lfR2(open-notes-adv-free);
  }catch(e){return null}
}

/* stock at what it cost, with the items it could not price counted, not hidden */
function lfStockAtCost(){
  let value=0, noCost=0;
  (db.items||[]).forEach(i=>{
    const q=+i.qty||0; if(!(q>0))return;
    const c=(typeof itemCost==='function')?itemCost(i.name):(+i.cost||0);
    if(c>0)value+=q*c; else noCost++;
  });
  return {value:lfR2(value),noCost};
}
