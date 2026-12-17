/* ============================================================
   الاشتراك والدفع - الآلية بس، من غير أي رقم نهائي.
   The subscription and payment mechanism. The price is ONE setting read from
   one place; nothing here hardcodes a number and nothing charges anyone. With
   no price set the screens say so instead of showing a figure, and the pay
   button stays off until an owner puts a payment link in.
   ============================================================ */
const BILL={
  def(){return {price:null,currency:'USD',period:'year',payUrl:'',plan:'',note:''}},
  cfg(){
    if(typeof db==='undefined'||!db)return this.def();
    db.settings=db.settings||{};
    if(!db.settings.billing)db.settings.billing=this.def();
    return Object.assign(this.def(),db.settings.billing);
  },
  set(patch){
    const c=Object.assign(this.cfg(),patch||{});
    db.settings.billing=c;
    if(typeof save==='function')save();
    return c;
  },
  hasPrice(){const p=this.cfg().price;return p!=null&&String(p).trim()!==''&&isFinite(Number(p))&&Number(p)>0},
  periodWord(p){return p==='month'?T('شهريًا','per month'):p==='once'?T('مرة واحدة','one time'):T('سنويًا','per year')},
  priceLabel(){
    const c=this.cfg();
    if(!this.hasPrice())return T('السعر لسه ما اتحددش','No price set yet');
    const n=Number(c.price);
    const s=n.toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2});
    return s+' '+(c.currency||'USD')+' '+this.periodWord(c.period);
  },
  canPay(){const c=this.cfg();return this.hasPrice()&&!!String(c.payUrl||'').trim()},
  /* what the customer sees on their own account screen */
  customerCard(){
    const c=this.cfg();
    return `<div class="card"><h3>💳 ${T('الاشتراك','Subscription')}</h3>
      <div class="ai-lim" style="margin:0 0 10px">${T('سعر الاشتراك وطريقة الدفع بيحددهم صاحب النظام، وبيوصلوك في رسالة مع التفعيل. مفيش أي مبلغ بيتخصم من غير موافقتك.','The owner sets the price and the way to pay, and you get them with your activation. Nothing is charged without your agreement.')}</div>
      <div class="kpis k4" style="margin-bottom:10px">
        <div class="kpi"><small>${T('الباقة','Plan')}</small><b style="font-size:18px">${esc(c.plan||T('لسه ما اتحددتش','not set'))}</b></div>
        <div class="kpi"><small>${T('السعر','Price')}</small><b style="font-size:18px">${esc(this.priceLabel())}</b></div>
      </div>
      ${this.canPay()
        ? `<a class="btn" style="display:inline-block;text-decoration:none" href="${esc(c.payUrl)}" target="_blank" rel="noopener">${T('افتح صفحة الدفع','Open the payment page')}</a>`
        : `<div class="cmuted" style="font-size:12px">${T('الدفع المباشر لسه مش متفعّل. صاحب النظام هيبعتلك لينك الدفع.','Direct payment is not switched on yet. The owner will send you the payment link.')}</div>`}
      ${c.note?`<div class="cmuted" style="font-size:12px;margin-top:8px">${esc(c.note)}</div>`:''}
    </div>`;
  },
  /* the owner's own screen: the one place the number is set */
  ownerView(B){
    const c=this.cfg();
    B.innerHTML=`<div class="card"><h3>💳 ${T('الاشتراك والدفع','Subscription and payment')}</h3>
      <div class="ai-lim" style="margin:0 0 12px">${T('السعر بيتحدد هنا وبس، وكل الشاشات بتقراه من المكان ده. سيب خانة السعر فاضية وكل حاجة هتقول «لسه ما اتحددش» بدل ما تعرض رقم.','The price is set here and nowhere else, and every screen reads it from here. Leave the price empty and everything says "no price set yet" instead of showing a figure.')}</div>
      <div class="grid">
        <div><label>${T('اسم الباقة','Plan name')}</label><input id="bl_plan" class="inp" value="${esc(c.plan)}" placeholder="${T('مثال: نسخة كاملة','e.g. Full edition')}"></div>
        <div><label>${T('السعر','Price')}</label><input id="bl_price" class="inp" type="number" step="any" value="${c.price==null?'':esc(c.price)}" placeholder="${T('سيبه فاضي لحد ما يتحدد','leave empty until decided')}"></div>
        <div><label>${T('العملة','Currency')}</label><input id="bl_cur" class="inp" value="${esc(c.currency)}"></div>
        <div><label>${T('الدورة','Period')}</label><select id="bl_per" class="inp">
          <option value="year" ${c.period==='year'?'selected':''}>${T('سنوي','yearly')}</option>
          <option value="month" ${c.period==='month'?'selected':''}>${T('شهري','monthly')}</option>
          <option value="once" ${c.period==='once'?'selected':''}>${T('مرة واحدة','one time')}</option>
        </select></div>
      </div>
      <div style="margin-top:10px"><label>${T('لينك الدفع (اختياري)','Payment link (optional)')}</label>
        <input id="bl_url" class="inp" dir="ltr" value="${esc(c.payUrl)}" placeholder="https://...">
        <div class="cmuted" style="font-size:11.5px;margin-top:4px">${T('لو سيبته فاضي، زرار الدفع عند العميل مش هيظهر وهيقول إن اللينك هيوصله.','Left empty, the customer sees no pay button and is told the link will reach them.')}</div></div>
      <div style="margin-top:10px"><label>${T('ملاحظة تظهر للعميل','A note for the customer')}</label>
        <input id="bl_note" class="inp" value="${esc(c.note)}"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="btn" onclick="billSave()">💾 ${T('احفظ','save')}</button>
        <span class="cmuted" style="font-size:12px;align-self:center">${T('المعروض للعميل دلوقتي:','What the customer sees now:')} <b>${esc(this.priceLabel())}</b></span>
      </div>
    </div>`;
  }
};
function billSave(){
  const g=id=>{const el=document.getElementById(id);return el?el.value:''};
  const raw=String(g('bl_price')).trim();
  const price=raw===''?null:Number(raw);
  BILL.set({plan:g('bl_plan').trim(),price:(price!=null&&isFinite(price))?price:null,
    currency:g('bl_cur').trim()||'USD',period:g('bl_per'),payUrl:g('bl_url').trim(),note:g('bl_note').trim()});
  if(typeof log==='function')log('تحديث إعداد الاشتراك');
  BILL.ownerView(document.querySelector('#body'));
  if(typeof toast==='function')toast(T('اتحفظت إعدادات الاشتراك','Subscription settings saved'),'ok');
}
(function installBillingTab(){
  if(typeof MODS==='undefined')return;
  const sys=MODS.find(m=>m.id==='sys');
  if(!sys||sys.tabs.some(t=>t.id==='billing'))return;
  const at=Math.max(0,sys.tabs.findIndex(t=>t.id==='bk'));
  sys.tabs.splice(at,0,{id:'billing',title:'الاشتراك والدفع',icon:'credit',custom:BILL.ownerView.bind(BILL)});
})();
