/* ============================================================
   اختبار دائم لنقطة البيع - يشتغل في المتصفح ومن غير أي مكتبة.
   A permanent regression test for the till. Paste it into the console of a
   page that has the app loaded, or let a headless run evaluate this file:

       node /tmp/cdp.mjs --url '.../index.html?demo=1' --js "$(cat tests/pos_regression.js)"

   It replaces the books with a known tiny set, rings one sale, and checks
   the four numbers a shopkeeper would notice: one receipt, one ledger entry
   for the money, the till up by exactly the sale, and a balanced trial
   balance. It answers {pass, checks:[...]} so a runner can fail on it.
   ============================================================ */
window.__posTest=(function(){
  const checks=[];
  const eq=(name,got,want)=>checks.push({name,got,want,ok:Math.abs((+got)-(+want))<0.01||String(got)===String(want)});

  const keep=JSON.stringify(db);           /* put the real books back at the end */
  try{
    db.settings.approval={enabled:false,above:10000};
    db.settings.taxRate=14;
    db.items=[{code:'T1',name:'صنف اختبار',wh:'المخزن الرئيسي',qty:50,cost:60,price:100,min:5}];
    db.customers=[];db.docs=[];db.journals=[];db.invMoves=[];db.collections=[];
    db.channels=[{name:'الخزينة',type:'نقدية',balance:1000}];
    if(typeof posSessions==='function')db.posSessions=[];

    /* the till needs an open session; open one the way the screen does */
    if(typeof posSessions==='function'){
      const s=posSessions();
      if(!s.length||!s.some(x=>x.state==='مفتوحة')){
        s.push({id:'POS-TEST',state:'مفتوحة',openedAt:new Date().toISOString(),sales:0,cash:0,card:0,count:0});
      }
    }

    posAdd('صنف اختبار');
    POS.pay='نقدي';
    posCheckout();

    const inv=db.docs.filter(d=>d.type==='invoice');
    const sale=inv[0]||{};
    const amount=+sale.total||0;
    const bal=db.journals.reduce((s,j)=>s+j.lines.reduce((a,l)=>a+(+l.dr||0)-(+l.cr||0),0),0);
    const cashLedger=db.journals.reduce((s,j)=>s+j.lines.filter(l=>l.acc==='الخزينة')
      .reduce((a,l)=>a+(+l.dr||0)-(+l.cr||0),0),0);

    eq('one invoice is created',inv.length,1);
    eq('the invoice is posted',sale.status,'confirmed');
    eq('exactly one receipt is recorded',db.collections.length,1);
    eq('the receipt equals the invoice',(db.collections[0]||{}).amt,amount);
    eq('the till went up by the sale only',db.channels[0].balance,1000+amount);
    eq('the ledger got the cash too',cashLedger,amount);
    eq('stock came down by the sold quantity',db.items[0].qty,49);
    eq('debits equal credits',Math.round(bal*100)/100,0);
    eq('the document is not paid twice',(+sale.paid||0),0);
  }catch(e){
    checks.push({name:'the sale ran without throwing',got:e.message,want:'no error',ok:false});
  }finally{
    try{db=JSON.parse(keep);if(typeof render==='function')render()}catch(e){}
  }
  const pass=checks.every(c=>c.ok);
  return {pass,checks};
})();
window.__posTest;
