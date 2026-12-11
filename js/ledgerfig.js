/* ============================================================
   One source for money figures: the posted entries.
   Every figure below is computed from db.journals, so it knows about
   returns, advances, asset purchases, payroll and anything else that
   reached the books. Document line lists know about none of that.
   Party balances stay on documents plus notes, which is where the
   outstanding amount actually lives.
   ============================================================ */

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
      dr:+r.dr||0,cr:+r.cr||0,entry:r.entry||r.ref,desc:r.desc||'',cc:r.cc||''}));
  }catch(e){}
  return [];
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

/* revenue and purchases by month, from the entries, so returns are already net */
function lfByMonth(n){
  const ms=(typeof monthsBack==='function')?monthsBack(n||6):[];
  const rev=ms.map(()=>0), pur=ms.map(()=>0);
  const idx={}; ms.forEach((x,i)=>idx[x.key]=i);
  lfRows().forEach(r=>{
    const k=lfMonth(r.dt); if(!(k in idx))return;
    if(r.acc==='إيرادات المبيعات')rev[idx[k]]+=r.cr-r.dr;
  });
  /* purchases are the bills net of debit notes, without VAT: what was bought,
     which is not the same as the movement in the inventory account */
  try{
    const net=(type,sign)=>{
      (typeof docsOf==='function'?docsOf(type):[]).forEach(d=>{
        if(d.status==='draft'||d.status==='cancelled')return;
        const k=lfMonth(d.date); if(!(k in idx))return;
        pur[idx[k]]+=(+d.untaxed||0)*sign;
      });
    };
    net('bill',1); net('debit',-1);
  }catch(e){}
  return {labels:ms.map(x=>x.label),sales:rev.map(v=>Math.round(v*100)/100),
    purch:pur.map(v=>Math.round(v*100)/100),keys:ms.map(x=>x.key)};
}

/* what a party actually owes: open documents less notes, the same rule the
   statements and the aging report use */
function lfPartyOpen(partner,side){
  try{
    const open=(typeof settlementOutstanding==='function'?settlementOutstanding():[])
      .filter(r=>DOCS[r.doc.type].side===side&&r.doc.partner===partner)
      .reduce((s,r)=>s+r.open,0);
    const noteType=side==='sales'?'credit':'debit';
    const notes=(typeof docsOf==='function'?docsOf(noteType):[])
      .filter(d=>d.partner===partner&&d.status!=='draft'&&d.status!=='cancelled')
      .reduce((s,d)=>s+(+d.total||0),0);
    return Math.max(0,Math.round((open-notes)*100)/100);
  }catch(e){return null}
}
function lfTotalOpen(side){
  try{
    const open=(typeof settlementOutstanding==='function'?settlementOutstanding():[])
      .filter(r=>DOCS[r.doc.type].side===side).reduce((s,r)=>s+r.open,0);
    const noteType=side==='sales'?'credit':'debit';
    const notes=(typeof docsOf==='function'?docsOf(noteType):[])
      .filter(d=>d.status!=='draft'&&d.status!=='cancelled').reduce((s,d)=>s+(+d.total||0),0);
    return Math.max(0,Math.round((open-notes)*100)/100);
  }catch(e){return null}
}

/* stock at what it cost, with the items it could not price counted, not hidden */
function lfStockAtCost(){
  let value=0, noCost=0;
  (db.items||[]).forEach(i=>{
    const q=+i.qty||0; if(!(q>0))return;
    const c=+i.cost||0;
    if(c>0)value+=q*c; else noCost++;
  });
  return {value:Math.round(value*100)/100,noCost};
}
