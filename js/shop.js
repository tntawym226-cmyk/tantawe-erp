/* ============================================================
   Simple store (eCommerce-lite): a public product page that
   creates a real order inside the system, and the shop orders
   land in the same chain as a till sale: invoice, stock, ledger.
   ============================================================ */
function shopCfg(){
  const s=(db.settings&&db.settings.shop)||{};
  return Object.assign({
    name:'متجر النيل',tag:'قطع غيار ومستلزمات كهربائية',logo:'ن',
    heroH:'اطلب اللي تحتاجه<br><em>ويوصلك لحد الباب</em>',
    heroP:'اختار من المنتجات، ضيفه للسلة، وسيب بياناتك. الطلب يدخل على طول على حسابات المتجر: مخزون وفاتورة وقيد، من غير ما حد يكتب حاجة تاني.',
    pill:'شحن لكل المحافظات',pill2:'الدفع عند الاستلام',
    ship:50,freeOver:1500,cod:true,bank:false,bankInfo:'',
    currency:'ج.م',auto:true,wh:'',items:{}
  },s);
}
function shopOrders(){ if(!Array.isArray(db.shopOrders))db.shopOrders=[]; return db.shopOrders }
function shopNew(){ return shopOrders().filter(o=>!o.invoice&&o.state!=='ملغي') }
function shopShipItem(){
  const name='خدمة التوصيل';
  db.items=db.items||[];
  if(!db.items.some(i=>i.name===name)){
    db.items.push({code:'SRV-SHIP',name,grp:'خدمات',unit:'خدمة',price:+shopCfg().ship||0,cost:0,qty:0,service:true,serviceOnly:true});
  }
  return name;
}
/* ---------- order -> invoice, through the same engine as any sale ---------- */
function shopConvert(id,silent){
  const o=shopOrders().find(x=>x.id===id);
  if(!o)return {err:'not found'};
  /* الحارس هنا مش في الواجهة بس: الطلب الملغي كان لسه بيتحوّل لفاتورة وقيد */
  if(shopOrderState(o)==='ملغي'||o.state==='ملغي'){
    if(!silent)toast(T('الطلب ملغي — مفيش تحويل لفاتورة','This order is cancelled - nothing to invoice'),'bad');
    return {err:'cancelled'};
  }
  if(o.invoice)return {err:'already',no:o.invoice};
  if(typeof guardWrite==='function'&&!guardWrite('create'))return {err:'guard'};
  const cfg=shopCfg();
  const rate=(+S().taxRate||0)/100;
  const partner=o.cust&&o.cust.name?o.cust.name:'عميل متجر';
  db.customers=db.customers||[];
  if(!db.customers.some(c=>c.name===partner)){
    db.customers.push({name:partner,phone:(o.cust&&o.cust.phone)||'',email:'',addr:(o.cust&&o.cust.addr)||'',taxNo:'',limit:0,rep:'',acc:'العملاء'});
  }
  const wh=cfg.wh||((db.warehouses[0]||{}).name||'');
  const lines=(o.lines||[]).map(l=>({item:l.item,desc:'',qty:+l.qty||0,
    price:+(((+l.price||0)/(1+rate))).toFixed(4),disc:0,tax:true,wh}));
  if(+o.ship>0){
    lines.push({item:shopShipItem(),desc:'',qty:1,price:+((+o.ship/(1+rate)).toFixed(4)),disc:0,tax:true,wh});
  }
  /* رقم الفاتورة بيتاخد مرة واحدة وقت الترحيل. كان الكود بيحجز رقم هنا،
     وconfirmDoc بيحجز رقم تاني لأنه لسه «مسودة» — فكل تحويل كان بيحرق رقمين
     ويسيب فجوة في التسلسل (1002 · 1004 · 1006) */
  const draftNo='DRAFT-'+o.id;
  const d={id:draftNo,no:draftNo,type:'invoice',date:o.dt||today(),due:o.dt||today(),partner,lines,
    status:'draft',paid:0,notes:'طلب متجر '+o.id+' — '+((o.cust&&o.cust.addr)||''),
    warehouse:wh,pay:o.pay||'الدفع عند الاستلام',shopOrder:o.id,channel:'store',
    createdAt:new Date().toISOString()};
  db.docs.push(d);
  confirmDoc(d.id);
  const saved=db.docs.find(x=>x.id===d.id);
  if(!saved||saved.status!=='confirmed'){
    db.docs=db.docs.filter(x=>x.id!==d.id);
    return {err:'post'};
  }
  o.invoice=saved.no; o.state='تم التحويل'; o.invoiceTotal=saved.total;
  if(o.pay&&/تحويل/.test(o.pay)){ /* bank transfer: still a receivable until the money lands */ }
  log('طلب متجر '+' '+o.id+' → '+saved.no);
  if(!silent){save();render();toast(T('تم تحويل الطلب لفاتورة','Store order turned into an invoice')+' '+saved.no,'ok')}
  return {no:saved.no,total:saved.total};
}
/* حالة الطلب بتتقرا من فاتورته: عميل رجّع الفاتورة، الطلب مايفضلش «تم التحويل»
   كأن مفيش حاجة حصلت */
function shopOrderState(o){
  if(!o)return '';
  if(!o.invoice)return o.state||'جديد';
  const inv=(db.docs||[]).find(d=>d&&(String(d.no)===String(o.invoice)||String(d.id)===String(o.invoice)));
  if(!inv)return o.state||'تم التحويل';
  if(inv.status==='cancelled')return 'ملغي';
  const tot=+inv.total||0;
  const cr=(typeof docCredited==='function')?docCredited(inv):0;
  if(tot>0&&cr>0.004)return cr>=tot-0.5?'مرتجع بالكامل':'مرتجع جزئياً';
  if(tot>0&&typeof docPaid==='function'&&docPaid(inv)>=tot-0.5)return 'مدفوع';
  return 'تم التحويل';
}
function shopProcessPending(){
  if(!shopCfg().auto)return 0;
  let n=0;
  shopNew().forEach(o=>{ const r=shopConvert(o.id,true); if(r&&r.no)n++ });
  if(n){save();}
  return n;
}
function shopReceiveOrder(o){
  if(!o||!o.id)return;
  if(shopOrders().some(x=>x.id===o.id))return;
  shopOrders().unshift(o);
  toast(T('طلب جديد من المتجر','New store order')+' '+o.id,'ok');
  if(shopCfg().auto)shopConvert(o.id,true);
  save();
  if(typeof view!=='undefined'&&view&&view.t==='sorders')render();
}
/* ---------- demo ---------- */
function shopDemo(){
  if(!shopOrders().length){
    const it=(db.items||[]);
    const pick=(n)=>{const i=it[n%it.length]||{name:'صنف',price:0};return {item:i.name,qty:1+(n%2),price:+i.price||0,unit:i.unit||''}};
    db.shopOrders=[
      {id:'WEB-0001',dt:today(),at:new Date().toISOString(),state:'جديد',source:'store',pay:'الدفع عند الاستلام',
       cust:{name:'سارة عبد الله',phone:'01001234567',addr:'١٢ شارع الجلاء، الدقي، الجيزة',note:'كلمني قبل التوصيل'},
       lines:[pick(0),pick(2)],ship:50,sub:0,total:0},
      {id:'WEB-0002',dt:today(),at:new Date().toISOString(),state:'جديد',source:'store',pay:'تحويل بنكي',
       cust:{name:'أحمد الشريف',phone:'01109876543',addr:'٧ شارع ٩، المعادي، القاهرة',note:''},
       lines:[pick(1)],ship:50,sub:0,total:0}
    ];
    db.shopOrders.forEach(o=>{o.sub=o.lines.reduce((a,l)=>a+l.price*l.qty,0);o.total=o.sub+o.ship});
  }
}
/* ---------- the shop's own data over Supabase ---------- */
function shopId(){const s=(typeof sessGet==='function')?sessGet():null;return (s&&s.user&&s.user.id)||''}
function shopLink(){
  const id=shopId(); if(!id)return '';
  const base=location.href.split('?')[0].replace(/index\.html$/,'');
  return base+'store.html?s='+id;
}
async function shopRest(path,opt){
  const s=(typeof sessGet==='function')?sessGet():null;
  if(!s||!s.access_token)throw new Error(T('سجّل الدخول الأول','Sign in first'));
  const ss=(typeof accEnsure==='function')?await accEnsure():s;
  return sbFetch(path,Object.assign({token:(ss&&ss.access_token)||s.access_token},opt||{}));
}
function shopErr(e){
  const m=(e&&e.message)||'';
  if(/Could not find the table|does not exist|PGRST205/i.test(m))return T('جدولا المتجر لسه مش موجودين في المشروع','The two store tables do not exist in the project yet');
  if(/permission denied|42501/i.test(m))return T('صلاحيات الجداول مش مظبوطة','The table permissions are not set up');
  return m||T('خطأ غير معروف','Unknown error');
}
async function shopPushCatalogue(){
  const id=shopId(); if(!id)throw new Error(T('سجّل الدخول الأول','Sign in first'));
  const cfg=shopCfg(), ov=cfg.items||{};
  const rows=shopCatalogue().map(i=>({owner:id,name:i.name,grp:i.grp||'',unit:i.unit||'',
    price:+i.price||0,stock:+i.qty||0,
    description:(ov[i.name]||{}).desc||'',badge:(ov[i.name]||{}).badge||'',active:true}));
  await shopRest('/rest/v1/store_products?owner=eq.'+id,{method:'DELETE',prefer:'return=minimal'});
  if(rows.length)await shopRest('/rest/v1/store_products',{method:'POST',prefer:'return=minimal',body:rows});
  cfg.pushedAt=new Date().toISOString(); db.settings.shop=cfg; save();
  return rows.length;
}
async function shopPullOrders(silent){
  const id=shopId(); if(!id)return 0;
  const rows=await shopRest('/rest/v1/store_orders?select=*&owner=eq.'+id+'&status=eq.new&order=created_at.asc');
  let n=0, ids=[];
  (rows||[]).forEach(r=>{
    ids.push(r.id);
    if(shopOrders().some(o=>o.id===r.order_no))return;
    let lines=r.lines; if(typeof lines==='string'){try{lines=JSON.parse(lines)}catch(e){lines=[]}}
    shopOrders().unshift({id:r.order_no,dt:String(r.created_at||'').slice(0,10),at:r.created_at,state:'جديد',source:'store',
      pay:r.pay||'',ship:+r.ship||0,total:+r.total||0,
      cust:{name:r.customer_name,phone:r.customer_phone,addr:r.customer_addr,note:r.note||''},
      lines:Array.isArray(lines)?lines:[],remote:r.id});
    n++;
  });
  if(ids.length){
    await shopRest('/rest/v1/store_orders?id=in.('+ids.join(',')+')',{method:'PATCH',prefer:'return=minimal',body:{status:'imported'}});
  }
  if(n){
    if(shopCfg().auto)shopOrders().filter(o=>o.state==='جديد').forEach(o=>{try{shopConvert(o.id,true)}catch(e){}});
    save();
    if(!silent){render();toast(T('وصل','Arrived')+' '+n+' '+T('طلب','orders'),'ok')}
    else{
      /* وضع «أنا أراجعه»: مفيش تحويل تلقائي، فالمستخدم لازم يعرف إن فيه طلبات
         جديدة مستنية بدل ما يفضل يبص على العدّاد من غير أي إشارة */
      const waiting=shopOrders().filter(o=>o.state==='جديد').length;
      if(!shopCfg().auto)toast(T('وصل','Arrived')+' '+n+' '+T('طلب جديد — مستني تحويلك','new order(s) waiting for you to convert'),'ok',
        {label:T('شوف الطلبات','Open the orders'),fn:()=>{try{render()}catch(e){}}});
      else if(waiting)toast(T('فيه ','There are ')+waiting+T(' طلب مستني التحويل',' order(s) waiting to be converted'),'warn');
    }
  }
  return n;
}
function shopConnCard(){
  const id=shopId(), link=shopLink(), cfg=shopCfg();
  const state=id?`<span class="badge ok dot">${T('متوصل بحسابك','Signed in')}</span>`:`<span class="badge warn dot">${T('مش متوصل','Not signed in')}</span>`;
  return `<div class="card" style="margin-bottom:16px">
    <div class="card-h"><h3>${T('ربط الصفحة بالمتجر','Connection to the store page')}</h3><span class="sp"></span>${state}</div>
    <div style="font-size:12.5px;line-height:1.9;color:var(--ink2)">
      ${T('الصفحة العامة بتقرأ المنتجات من حساب المتجر وبتكتب الطلب عليه، عشان طلب العميل من موبايله يوصل هنا.','The public page reads the products from the shop account and writes the order to it, so a customer ordering from their own phone reaches this screen.')}
    </div>
    <div class="field" style="margin-top:12px"><label>${T('رابط المتجر','Store link')}</label>
      <div style="display:flex;gap:8px">
        <input class="inp mono" id="sh_link" readonly value="${esc2(link||T('سجّل الدخول الأول','Sign in first'))}" style="font-size:11.5px">
        <button class="btn sec" onclick="shopCopyLink()">${icon('file')}</button>
      </div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="btn" onclick="shopPushUI()">${icon('download')} ${T('ارفع المنتجات للمتجر','Push the products up')}</button>
      <button class="btn sec" onclick="shopPullUI()">${icon('inbox')} ${T('اسحب الطلبات','Pull the orders')}</button>
      <button class="btn sec" onclick="shopTestUI()">${icon('check')} ${T('اختبر الاتصال','Test the connection')}</button>
    </div>
    <div id="sh_conn" style="font-size:12px;margin-top:12px;color:var(--muted);line-height:1.9">
      ${cfg.pushedAt?T('آخر رفع للمنتجات','Last catalogue push')+': '+esc2(new Date(cfg.pushedAt).toLocaleString('ar-EG')):T('لسه مرفعتش المنتجات','Products not pushed yet')}
    </div>
  </div>`;
}
function shopConnMsg(html,bad){
  const el=document.getElementById('sh_conn'); if(!el)return;
  el.innerHTML=html; el.style.color=bad?'var(--bad)':'var(--brand)';
}
async function shopPushUI(){
  shopConnMsg('...');
  try{const n=await shopPushCatalogue();shopConnMsg(T('اترفع','Pushed')+' '+n+' '+T('منتج للمتجر','products to the store'),false);}
  catch(e){shopConnMsg(T('تعذر الرفع: ','Could not push: ')+shopErr(e),true)}
}
async function shopPullUI(){
  shopConnMsg('...');
  try{const n=await shopPullOrders(true);shopConnMsg(n?T('وصل','Arrived')+' '+n+' '+T('طلب جديد','new orders'):T('مفيش طلبات جديدة','No new orders'),false);}
  catch(e){shopConnMsg(T('تعذر السحب: ','Could not pull: ')+shopErr(e),true)}
}
async function shopTestUI(){
  shopConnMsg('...');
  try{
    const id=shopId(); if(!id)throw new Error(T('سجّل الدخول الأول','Sign in first'));
    const p=await shopRest('/rest/v1/store_products?select=name&owner=eq.'+id+'&limit=1');
    const o=await shopRest('/rest/v1/store_orders?select=id&owner=eq.'+id+'&limit=1');
    shopConnMsg(T('الاتصال شغال: جدول المنتجات وجدول الطلبات موجودين.','Connected: both the products and orders tables answer.'),false);
  }catch(e){shopConnMsg(T('الاتصال مش مظبوط: ','Not connected: ')+shopErr(e),true)}
}

/* ---------- screens ---------- */
function shopStoreView(B){
  const cfg=shopCfg(), orders=shopOrders();
  const todayOrders=orders.filter(o=>(o.dt||'')===today());
  const value=todayOrders.reduce((a,o)=>a+(+o.total||0),0);
  const fresh=shopNew().length;
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('cart')}</span> ${T('المتجر','Store')}</h1>
    <p>${T('صفحة بضاعة يفتحها العميل من غير تسجيل دخول، وكل طلب منها ينزل على نفس دورة البيع: فاتورة ومخزون وقيد.','A public product page the customer opens without signing in, and every order from it enters the same sale chain: invoice, stock, ledger.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="shopCopyLink()">${icon('file')} ${T('نسخ رابط المتجر','Copy store link')}</button>
    <button class="btn" onclick="window.open('store.html?preview=1','_blank')">${icon('eye')} ${T('فتح المتجر','Open the store')}</button>
  </div></div>
  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('cart')}</span><small>${T('طلبات اليوم','Orders today')}</small><b>${todayOrders.length}</b><span class="delta">${money2(value)}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--warn-soft)">${icon('inbox')}</span><small>${T('بانتظار التحويل','Waiting to be invoiced')}</small><b>${fresh}</b><span class="delta">${fresh?T('تحتاج إجراء','needs action'):T('الكل متحوّل','all converted')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--info-soft)">${icon('box')}</span><small>${T('منتجات معروضة','Products shown')}</small><b>${shopCatalogue().length}</b><span class="delta">${T('من','of')} ${(db.items||[]).length}</span></div>
    <div class="kpi"><span class="k-ic">${icon('chart')}</span><small>${T('إجمالي طلبات المتجر','Store orders, all time')}</small><b>${orders.length}</b><span class="delta">${money2(orders.reduce((a,o)=>a+(+o.total||0),0))}</span></div>
  </div>
  ${shopConnCard()}
  <div class="card" style="padding:12px">
    <div class="card-h" style="margin-bottom:10px"><h3>${T('معاينة مباشرة','Live preview')}</h3><span class="sp"></span>
      <span class="badge info dot">store.html</span></div>
    <iframe src="${shopId()?('store.html?s='+shopId()):'store.html?preview=1'}" title="store" style="width:100%;height:660px;border:1px solid rgba(255,255,255,.08);border-radius:16px;background:#050d0c"></iframe>
    <div style="font-size:11.5px;color:var(--muted);margin-top:10px;line-height:1.8">
      ${T('دي الصفحة اللي العميل بيشوفها. اطلب منها هنا في النسخة التجريبية وهتلاقي الطلب في «طلبات المتجر».','This is the page the customer sees. Order from it here in the demo and the order shows up in "Store orders".')}
    </div>
  </div>`;
}
function shopCopyLink(){
  const url=shopLink()||location.href.split('?')[0].replace(/index\.html$/,'')+'store.html';
  try{navigator.clipboard.writeText(url)}catch(e){}
  openModal(`<div style="font-size:12.8px;line-height:1.9">${T('ابعت الرابط ده للعملاء:','Send this link to customers:')}
    <div class="mono" style="margin-top:10px;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,.04);word-break:break-all">${esc2(url)}</div>
    <div style="color:var(--muted);font-size:11.5px;margin-top:10px">${T('الرابط يفتح على نفس المتصفح اللي فيه بيانات المتجر، ولو فتحه عميل من جهاز تاني لازم يتوصل بنفس قاعدة البيانات.','The page reads the store data from this browser; a customer on another device needs the same database behind it.')}</div></div>`,
    {title:T('رابط المتجر','Store link'),width:520,footer:`<button class="btn" onclick="closeModal()">${T('تم','Done')}</button>`});
}
function shopCatalogue(){
  const cfg=shopCfg(), ov=cfg.items||{};
  return (db.items||[]).filter(i=>!i.archived&&(()=>{const o=ov[i.name];return !o||o.on!==false})()).map(i=>{
    const o=ov[i.name]||{};return {...i,price:o.price!=null?+o.price:+i.price||0,desc:o.desc||'',badge:o.badge||''};
  });
}
function shopOrdersView(B){
  if(!DEMO&&shopId()){try{shopPullOrders(true)}catch(e){}}
  const list=shopOrders().slice().sort((a,b)=>String(b.at||b.dt).localeCompare(String(a.at||a.dt)));
  const fresh=shopNew();
  const val=list.reduce((a,o)=>a+(+o.total||0),0);
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('inbox')}</span> ${T('طلبات المتجر','Store orders')}</h1>
    <p>${T('كل طلب جاي من صفحة المتجر. التحويل لفاتورة يمشي على نفس محرك المستندات، فالكمية تخرج من المخزون والقيد يترحّل لوحده.','Every order that came from the store page. Converting it runs the same document engine, so stock leaves and the entry posts on its own.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="shopConvertAll()">${T('تحويل كل الجديد','Convert all new')}</button>
    <button class="btn" onclick="go('shop','store')">${T('المتجر','Store')}</button>
  </div></div>
  <div class="kpis k3">
    <div class="kpi"><span class="k-ic">${icon('inbox')}</span><small>${T('طلبات','Orders')}</small><b>${list.length}</b><span class="delta">${money2(val)}</span></div>
    <div class="kpi warn"><span class="k-ic">${icon('alert')}</span><small>${T('جديد','New')}</small><b>${fresh.length}</b><span class="delta">${T('مستني تحويل','waiting')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--ok-soft)">${icon('check')}</span><small>${T('تم التحويل','Invoiced')}</small><b>${list.filter(o=>o.invoice).length}</b><span class="delta">${T('فاتورة صادرة','invoices issued')}</span></div>
  </div>
  <div class="card tight"><div class="tw"><table class="tbl" style="min-width:980px">
    <thead><tr><th>${T('الطلب','Order')}</th><th>${T('التاريخ','Date')}</th><th>${T('العميل','Customer')}</th>
      <th>${T('الموبايل','Phone')}</th><th>${T('الأصناف','Items')}</th><th style="text-align:end">${T('الإجمالي','Total')}</th>
      <th>${T('الدفع','Payment')}</th><th>${T('الفاتورة','Invoice')}</th><th></th></tr></thead>
    <tbody>${list.map(o=>`<tr>
      <td><b>${esc2(o.id)}</b></td><td class="mono">${fmtDate(o.dt)}</td>
      <td><b>${esc2((o.cust||{}).name||'')}</b><div style="font-size:11px;color:var(--muted)">${esc2((o.cust||{}).addr||'')}</div></td>
      <td class="mono">${esc2((o.cust||{}).phone||'')}</td>
      <td>${(o.lines||[]).length} <span style="color:var(--muted)">· ${fmtNum((o.lines||[]).reduce((a,l)=>a+(+l.qty||0),0),0)}</span></td>
      <td class="num" style="text-align:end">${money2(o.total)}</td>
      <td><span class="badge ${/تحويل/.test(o.pay||'')?'info':'ok'}">${esc2(o.pay||'')}</span></td>
      <td>${(()=>{const st=shopOrderState(o);
        if(o.invoice)return `<b class="mono" style="color:var(--brand)">${esc2(o.invoice)}</b><div style="font-size:11px;color:var(--muted)">${esc2(st)}</div>`;
        if(st==='ملغي')return `<span class="badge bad dot">${T('ملغي','cancelled')}</span>`;
        return `<span class="badge warn dot">${esc2(st||T('جديد','new'))}</span>`})()}</td>
      <td class="act">${o.invoice?`<button title="${T('عرض','View')}" onclick="docOpen('${esc2(o.invoice)}')">${icon('eye')}</button>`
        :(shopOrderState(o)==='ملغي'?`<span class="cmuted" style="font-size:11px">${T('ملغي','cancelled')}</span>`
          :`<button title="${T('تحويل لفاتورة','Make the invoice')}" onclick="shopConvert('${esc2(o.id)}')">${icon('check')}</button>`)}
        ${shopOrderState(o)==='ملغي'?'':`<button title="${T('إلغاء','Cancel')}" onclick="shopCancel('${esc2(o.id)}')">${icon('close')}</button>`}</td>
    </tr>`).join('')||`<tr><td colspan="9" class="empty">${T('لا طلبات لسه','No store orders yet')}</td></tr>`}</tbody></table></div></div>`;
}
/* إلغاء الطلب من شاشة الطلبات. طلب لسه ما اتحوّلش مفيش عليه أي أثر محاسبي،
   فالإلغاء بيقفله وخلاص. طلب اتحوّل لفاتورة مايتلغيش من ضهرها — بيودّي على
   إشعار دائن، لأن الإيراد والضريبة والمخزون كلهم اتحركوا في الدفاتر. */
function shopCancel(id){
  const o=shopOrders().find(x=>x.id===id);
  if(!o){toast(T('الطلب مش موجود','Order not found'),'bad');return}
  if(o.state==='ملغي'){toast(T('الطلب ملغي بالفعل','Already cancelled'),'warn');return}
  const inv=o.invoice?(db.docs||[]).find(d=>d&&(String(d.no)===String(o.invoice)||String(d.id)===String(o.invoice))):null;
  if(inv){
    const tot=+inv.total||0, cr=(typeof docCredited==='function')?docCredited(inv):0;
    if(inv.status==='confirmed'&&cr<tot-0.5){
      openModal(`<div style="font-size:13.2px;line-height:1.9">
        <b>${T('الطلب اتحوّل لفاتورة ','This order was invoiced as ')}${esc2(inv.no)}</b>
        <div style="margin-top:6px">${T('الإلغاء مايتمش من هنا: الفاتورة مرحّلة، وفيها إيراد وضريبة ومخزون. الطريق الصح إشعار دائن على الفاتورة، وبعدها الطلب يبقى «مرتجع».','It cannot be cancelled here: the invoice is posted, with revenue, tax and stock behind it. The right way is a credit note on the invoice; the order then reads as returned.')}</div>
        <div style="margin-top:6px">${T('المتبقي على الفاتورة: ','Open on the invoice: ')}<b>${money2(Math.max(0,tot-cr))}</b></div>
      </div>`,{title:T('إلغاء طلب مرحّل','Cancelling an invoiced order'),width:560,
        footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>
                <button class="btn" onclick="closeModal();docFrom('${esc2(inv.id)}','credit',{amount:${Math.max(0,tot-cr)}})">${T('افتح إشعار دائن على الفاتورة','Open a credit note for it')}</button>`});
      return;
    }
    /* الفاتورة ملغاة أو مرتجعة بالكامل: الطلب يتقفل كملغي */
  }
  confirmDialog(T('إلغاء الطلب','Cancel the order'),
    T('هيتقفل الطلب وحالته تبقى «ملغي». الطلب ده مش في الدفاتر، فمفيش أي قيد هيتأثر.','The order is closed and marked cancelled. It was never in the books, so no entry is affected.'),
    ()=>{
      o.state='ملغي'; o.cancelledAt=new Date().toISOString();
      try{ if(typeof log==='function')log('إلغاء طلب متجر '+o.id) }catch(e){}
      save(); render();
      toast(T('الطلب اتلغى','Order cancelled')+' — '+o.id,'ok');
    });
}
function shopConvertAll(){
  const list=shopNew();
  if(!list.length){toast(T('مفيش طلبات جديدة','Nothing new'),'warn');return}
  let n=0;list.forEach(o=>{const r=shopConvert(o.id,true);if(r&&r.no)n++});
  save();render();toast(T('اتحوّل','Converted')+' '+n+' '+T('طلب','orders'),'ok');
}
function shopProductsView(B){
  const cfg=shopCfg(), ov=cfg.items||{};
  const rows=(db.items||[]).map(i=>{
    const o=ov[i.name]||{};
    return {name:i.name,grp:i.grp||'',stock:+i.qty||0,base:+i.price||0,
      on:o.on!==false,price:o.price!=null?+o.price:+i.price||0,desc:o.desc||'',badge:o.badge||''};
  });
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('box')}</span> ${T('منتجات المتجر','Store products')}</h1>
    <p>${T('اللي تشيل علامته مش بيظهر في الصفحة. تقدر تغيّر سعر العرض أو تكتب وصف قصير من غير ما تلمس سعر البيع في النظام.','Anything you uncheck disappears from the page. You can change the displayed price or write a short description without touching the price the system sells at.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="shopSaveProducts()">${icon('check')} ${T('حفظ','Save')}</button>
  </div></div>
  <div class="card tight"><div class="tw"><table class="tbl" style="min-width:980px">
    <thead><tr><th>${T('معروض','Shown')}</th><th>${T('الصنف','Product')}</th><th>${T('المخزون','Stock')}</th>
      <th>${T('سعر البيع','Sale price')}</th><th>${T('سعر العرض','Shown price')}</th><th>${T('وصف قصير','Short line')}</th><th>${T('شارة','Badge')}</th></tr></thead>
    <tbody>${rows.map((r,i)=>`<tr>
      <td><input type="checkbox" data-sp="on" data-name="${esc2(r.name)}" ${r.on?'checked':''} style="accent-color:#3fe0a4;width:17px;height:17px"></td>
      <td><b>${esc2(r.name)}</b><div style="font-size:11px;color:var(--muted)">${esc2(r.grp)}</div></td>
      <td class="num">${fmtNum(r.stock,0)}</td>
      <td class="num">${money2(r.base)}</td>
      <td><input class="inp" type="number" step="any" data-sp="price" data-name="${esc2(r.name)}" value="${r.price}" style="width:110px;min-height:32px;padding:3px 8px"></td>
      <td><input class="inp" data-sp="desc" data-name="${esc2(r.name)}" value="${esc2(r.desc)}" placeholder="${T('سطر يشرح الصنف','one line about it')}" style="min-height:32px;padding:3px 8px"></td>
      <td><input class="inp" data-sp="badge" data-name="${esc2(r.name)}" value="${esc2(r.badge)}" placeholder="—" style="width:110px;min-height:32px;padding:3px 8px"></td>
    </tr>`).join('')}</tbody></table></div></div>`;
}
function shopSaveProducts(){
  const cfg=shopCfg(); cfg.items=cfg.items||{};
  document.querySelectorAll('[data-sp]').forEach(el=>{
    const name=el.getAttribute('data-name'), k=el.getAttribute('data-sp');
    cfg.items[name]=cfg.items[name]||{};
    if(k==='on')cfg.items[name].on=el.checked;
    else cfg.items[name][k]=k==='price'?(+el.value||0):el.value;
  });
  db.settings.shop=cfg; save(); render(); toast(T('تم الحفظ','Saved'),'ok');
}
function shopSettingsView(B){
  const c=shopCfg();
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('settings')}</span> ${T('إعدادات المتجر','Store settings')}</h1>
    <p>${T('اسم المتجر والكلام اللي فوق، والشحن، وطرق الدفع، وهل الطلب يتحوّل لفاتورة لوحده.','The store name and headline, delivery, payment methods, and whether an order turns into an invoice by itself.')}</p>
  </div></div>
  ${shopConnCard()}
  <div class="card">
    <div class="form-grid">
      <div class="field"><label>${T('اسم المتجر','Store name')}</label><input class="inp" id="sh_name" value="${esc2(c.name)}"></div>
      <div class="field"><label>${T('سطر تحت الاسم','Line under the name')}</label><input class="inp" id="sh_tag" value="${esc2(c.tag)}"></div>
      <div class="field"><label>${T('حرف الشعار','Logo letter')}</label><input class="inp" id="sh_logo" value="${esc2(c.logo)}" maxlength="2"></div>
      <div class="field"><label>${T('شارة فوق العنوان','Chip above the headline')}</label><input class="inp" id="sh_pill" value="${esc2(c.pill)}"></div>
      <div class="field span2"><label>${T('العنوان الرئيسي (سطرين)','Headline (two lines)')}</label><input class="inp" id="sh_h" value="${esc2(c.heroH)}"></div>
      <div class="field span2"><label>${T('النص تحته','Paragraph under it')}</label><textarea class="inp" id="sh_p" rows="3">${esc2(c.heroP)}</textarea></div>
      <div class="field"><label>${T('سعر التوصيل','Delivery fee')}</label><input class="inp" type="number" step="any" id="sh_ship" value="${c.ship}"></div>
      <div class="field"><label>${T('توصيل مجاني فوق','Free delivery over')}</label><input class="inp" type="number" step="any" id="sh_free" value="${c.freeOver}"></div>
      <div class="field"><label>${T('مخزن الطلبات','Warehouse for orders')}</label>
        <select class="select" id="sh_wh">${(db.warehouses||[]).map(w=>`<option ${w.name===c.wh?'selected':''}>${esc2(w.name)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('الدفع عند الاستلام','Cash on delivery')}</label>
        <select class="select" id="sh_cod"><option value="1" ${c.cod?'selected':''}>${T('مفعّل','On')}</option><option value="0" ${!c.cod?'selected':''}>${T('مقفول','Off')}</option></select></div>
      <div class="field"><label>${T('تحويل بنكي','Bank transfer')}</label>
        <select class="select" id="sh_bank"><option value="1" ${c.bank?'selected':''}>${T('مفعّل','On')}</option><option value="0" ${!c.bank?'selected':''}>${T('مقفول','Off')}</option></select></div>
      <div class="field"><label>${T('بيانات التحويل','Bank details shown to the customer')}</label><input class="inp" id="sh_binfo" value="${esc2(c.bankInfo)}"></div>
      <div class="field"><label>${T('الطلب يتحوّل لفاتورة لوحده','Turn an order into an invoice automatically')}</label>
        <select class="select" id="sh_auto"><option value="1" ${c.auto?'selected':''}>${T('أيوه، على طول','Yes, at once')}</option><option value="0" ${!c.auto?'selected':''}>${T('لأ، أنا أراجعه','No, I review it')}</option></select></div>
    </div>
    <div class="form-actions"><button class="btn" onclick="shopSaveCfg()">${icon('check')} ${T('حفظ','Save')}</button>
      <button class="btn sec" onclick="shopProcessPending();toast('تم','ok')">${T('ترحيل الطلبات المعلقة','Post the waiting orders')}</button></div>
  </div>`;
}
function shopSaveCfg(){
  const v=id=>{const e=document.getElementById(id);return e?e.value:''};
  const c=shopCfg();
  c.name=v('sh_name');c.tag=v('sh_tag');c.logo=v('sh_logo');c.pill=v('sh_pill');
  c.heroH=v('sh_h');c.heroP=v('sh_p');c.ship=+v('sh_ship')||0;c.freeOver=+v('sh_free')||0;
  c.wh=v('sh_wh');c.cod=v('sh_cod')==='1';c.bank=v('sh_bank')==='1';c.bankInfo=v('sh_binfo');
  c.auto=v('sh_auto')==='1';
  db.settings.shop=c; save(); render(); toast(T('تم الحفظ','Saved'),'ok');
}
/* ---------- install ---------- */
function installShopModule(){
  if(!Array.isArray(db.shopOrders))db.shopOrders=[];
  if(!db.settings.shop)db.settings.shop=shopCfg();
  if(DEMO){try{shopDemo()}catch(e){console.error('shopDemo',e)}}
  else{setTimeout(()=>{try{shopPullOrders(true)}catch(e){}},1800)}
  window.addEventListener('message',e=>{
    if(e&&e.data&&e.data.t==='tantawe-shop-order'){try{shopReceiveOrder(e.data.order)}catch(err){console.error('shop order',err)}}
  });
  if(!MODS.some(m=>m.id==='shop')){
    const mod={id:'shop',name:'المتجر',icon:'box2',color:'#63b8ff',sub:'صفحة بيع أونلاين وطلبات تدخل على النظام',
      tabs:[
        {id:'store',title:'المتجر',icon:'eye',custom:shopStoreView},
        {id:'sorders',title:'طلبات المتجر',icon:'inbox',custom:shopOrdersView},
        {id:'sprod',title:'منتجات المتجر',icon:'box',custom:shopProductsView},
        {id:'sset',title:'إعدادات المتجر',icon:'settings',custom:shopSettingsView}
      ]};
    const i=MODS.findIndex(m=>m.id==='crm');
    if(i>=0)MODS.splice(i,0,mod); else MODS.push(mod);
    MOD_ICON.shop='box2';
  }
  try{Object.assign(EN_DICT,{
    'المتجر':'Store','طلبات المتجر':'Store orders','منتجات المتجر':'Store products','إعدادات المتجر':'Store settings',
    'نسخ رابط المتجر':'Copy store link','فتح المتجر':'Open the store','رابط المتجر':'Store link','معاينة مباشرة':'Live preview',
    'بانتظار التحويل':'Waiting to be invoiced','تحتاج إجراء':'needs action','الكل متحوّل':'all converted',
    'منتجات معروضة':'Products shown','إجمالي طلبات المتجر':'Store orders, all time','طلبات اليوم':'Orders today',
    'تحويل لفاتورة':'Make the invoice','تحويل كل الجديد':'Convert all new','مستني تحويل':'waiting','تم التحويل':'Invoiced',
    'فاتورة صادرة':'invoices issued','لا طلبات لسه':'No store orders yet','لا طلبات':'No orders','سعر العرض':'Shown price',
    'شارة':'Badge','وصف قصير':'Short line','سطر يشرح الصنف':'one line about it','معروض':'Shown','سعر التوصيل':'Delivery fee',
    'توصيل مجاني فوق':'Free delivery over','مخزن الطلبات':'Warehouse for orders','بيانات التحويل':'Bank details shown to the customer',
    'الطلب يتحوّل لفاتورة لوحده':'Turn an order into an invoice automatically','أيوه، على طول':'Yes, at once','لأ، أنا أراجعه':'No, I review it',
    'ترحيل الطلبات المعلقة':'Post the waiting orders','طلب متجر':'Store order','حرف الشعار':'Logo letter','سطر تحت الاسم':'Line under the name',
    'شارة فوق العنوان':'Chip above the headline','العنوان الرئيسي (سطرين)':'Headline (two lines)','النص تحته':'Paragraph under it',
    'طلب جديد من المتجر':'New store order','تم تحويل الطلب لفاتورة':'Store order turned into an invoice','خدمة التوصيل':'Delivery service',
    'ربط الصفحة بالمتجر':'Connection to the store page','متوصل بحسابك':'Signed in','مش متوصل':'Not signed in',
    'ارفع المنتجات للمتجر':'Push the products up','اسحب الطلبات':'Pull the orders','اختبر الاتصال':'Test the connection',
    'آخر رفع للمنتجات':'Last catalogue push','لسه مرفعتش المنتجات':'Products not pushed yet',
    'جدولا المتجر لسه مش موجودين في المشروع':'The two store tables do not exist in the project yet',
    'صلاحيات الجداول مش مظبوطة':'The table permissions are not set up','سجّل الدخول الأول':'Sign in first'
  })}catch(e){}
}
