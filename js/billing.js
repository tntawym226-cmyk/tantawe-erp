/* ============================================================
   الاشتراك والدفع - الآلية بس، من غير أي رقم نهائي.
   The subscription and payment mechanism. The price is ONE setting, read from
   the server when signed in and from this browser in the demo; nothing here
   hardcodes a number and nothing charges anyone.

   The subscription itself (plan, paid-until, status) lives on the tenant in
   the database, so a customer cannot move it from the browser. When it has
   ended the program still opens and everything stays readable and
   exportable; only saving is off, with a renew button.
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
  /* what the server says about this tenant, and the price it holds */
  sub(){return SUB.data||null},
  serverBilling(){
    const b=SUB.data&&SUB.data.billing;
    return (b&&typeof b==='object'&&Object.keys(b).length)?b:null;
  },
  /* the server wins whenever it has an answer; the demo uses the browser */
  eff(){
    const b=this.serverBilling();
    if(!b)return this.cfg();
    return Object.assign(this.def(),{
      price:(b.price==null||b.price==='')?null:Number(b.price),
      currency:b.currency||'USD',period:b.period||'year',
      plan:b.plan||'',payUrl:b.payUrl||'',note:b.note||''});
  },
  async loadSub(force){
    if(typeof DEMO!=='undefined'&&DEMO){SUB.loaded=true;return null}
    if(typeof cloudReady!=='function'||!cloudReady()){SUB.loaded=true;return null}
    const s=(typeof sessGet==='function')?sessGet():null;
    if(!s||!s.access_token){SUB.loaded=true;SUB.data=null;return null}
    if(SUB.loaded&&!force)return SUB.data;
    try{SUB.data=await rpc('my_subscription',{},s.access_token);SUB.err=''}
    catch(e){SUB.err=errHuman(e,T('مش قادر أقرا حالة الاشتراك دلوقتي.','Could not read the subscription state right now.'))}
    SUB.loaded=true;
    try{if(typeof BILL.banner==='function')BILL.banner()}catch(e){}
    return SUB.data;
  },
  /* demo | unknown | none | active | expired */
  state(){
    if(typeof DEMO!=='undefined'&&DEMO)return 'demo';
    const t=SUB.data&&SUB.data.tenant;
    if(!t)return SUB.loaded?'none':'unknown';
    if(t.paid_until==null)return 'none';
    return Number(t.days_left)<0?'expired':'active';
  },
  blocked(){return this.state()==='expired'},
  daysLeft(){const t=SUB.data&&SUB.data.tenant;return t&&t.paid_until!=null?Number(t.days_left):null},
  /* every write of business data asks this first */
  guard(){
    if(!this.blocked())return true;
    if(typeof toast==='function')toast(T('الاشتراك انتهى — البيانات للقراءة بس. التجديد من «الحساب والمزامنة».','Subscription ended — read only. Renew from the account screen.'),'err');
    return false;
  },
  /* الباقات اللي صاحب النظام قررها. الأرقام دي **إعداد** بيتخزن في الدفتر
     (وبيتقرا من السيرفر لو موجود)، مش شرط في الكود: تتعدل من الشاشة.
     وفي الديمو مابنكتبش سعر خالص — الصفحة العامة والديمو من غير أرقام. */
  planDefaults(){
    return [
      {id:'monthly', label:'اشتراك شهري', price:10, currency:'USD', period:'month'},
      {id:'lifetime',label:'ترخيص دائم',  price:350,currency:'USD', period:'once'}
    ];
  },
  ensurePlans(){
    if(typeof DEMO!=='undefined'&&DEMO)return [];
    db.settings=db.settings||{};
    const b=db.settings.billing=Object.assign(this.def(),db.settings.billing||{});
    if(!Array.isArray(b.plans)||!b.plans.length){
      b.plans=this.planDefaults();
      if(b.price==null||b.price===''){b.price=b.plans[0].price;b.currency=b.plans[0].currency;b.period=b.plans[0].period}
      try{if(typeof save==='function')save()}catch(e){}
    }
    return b.plans;
  },
  plans(){
    const srv=this.serverBilling();
    if(srv&&Array.isArray(srv.plans)&&srv.plans.length)return srv.plans;
    return this.ensurePlans();
  },
  planLine(p){
    const n=Number(p.price);
    if(!isFinite(n)||n<=0)return T('لسه ما اتحددش','not set');
    return n.toLocaleString('en-US')+' '+(p.currency||'USD')+' '+this.periodWord(p.period);
  },
  setPlan(id,patch){
    const list=this.plans().map(p=>p.id===id?Object.assign({},p,patch):p);
    db.settings.billing.plans=list;
    if(typeof save==='function')save();
    return list;
  },
  hasPrice(){const p=this.eff().price;return p!=null&&String(p).trim()!==''&&isFinite(Number(p))&&Number(p)>0},
  periodWord(p){return p==='month'?T('شهريًا','per month'):p==='once'?T('مرة واحدة','one time'):T('سنويًا','per year')},
  priceLabel(){
    const c=this.eff();
    if(!this.hasPrice())return T('السعر لسه ما اتحددش','No price set yet');
    const n=Number(c.price);
    const s=n.toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2});
    return s+' '+(c.currency||'USD')+' '+this.periodWord(c.period);
  },
  /* اللينك اللي زرار الدفع بيفتحه — شرط واحد بيتقرا منه كل حاجة:
     الشاشة اللي العميل بيشوفها، والبانر، وشاشة صاحب النظام. لازم http(s)
     عشان ما ينفعش يتحط لينك بيشتغل كود جوه الصفحة. */
  payHref(){
    const u=String((this.eff()||{}).payUrl||'').trim();
    return /^https?:\/\//i.test(u)?u:'';
  },
  canPay(){return !!this.payHref()},
  statusLine(){
    const st=this.state(),t=SUB.data&&SUB.data.tenant;
    if(st==='expired')return {tone:'bad',text:T('الاشتراك انتهى في '+esc(t.paid_until)+' — البيانات كلها موجودة وتقدر تقراها وتصدّرها.','Ended on '+esc(t.paid_until)+' — everything is still here and readable.')};
    if(st==='active')return {tone:'ok',text:T('مفعّل لحد '+esc(t.paid_until)+' — باقي '+this.daysLeft()+' يوم.','Active until '+esc(t.paid_until)+' — '+this.daysLeft()+' days left.')};
    if(st==='none'&&t)return {tone:'warn',text:T('مفيش تاريخ تفعيل مسجّل. صاحب النظام بيحدده مع التفعيل.','No activation date yet. The owner sets it with your activation.')};
    return null;
  },
  /* the banner that stays on every screen while saving is off */
  banner(){
    if(typeof window!=='undefined'&&window.TANTAWE_LIC)return;
    let el=document.getElementById('subBanner');
    const soon=this.state()==='active'&&this.daysLeft()!=null&&this.daysLeft()<=7;
    if(soon&&!this.blocked()){
      const d=this.daysLeft();
      if(!el){
        el=document.createElement('div');el.id='subBanner';
        const shell=document.querySelector('.shell');
        if(shell)shell.insertBefore(el,shell.firstChild); else document.body.insertBefore(el,document.body.firstChild);
      }
      el.className='soon';
      el.innerHTML='<span class="sb-ic">⏳</span><span class="sb-tx">'+
        T('باقي '+d+' يوم في اشتراكك — البيانات ملكك، والتجديد من «الحساب».',
          d+' days left on your subscription - your data stays yours; renew from the account screen.')+
        '</span><button class="btn sec sb-btn" onclick="go(\'sys\',\'lic\')">'+T('الحساب','Account')+'</button>';
      return;
    }
    if(!this.blocked()){if(el)el.remove();return}
    const t=SUB.data&&SUB.data.tenant;
    if(!el){
      el=document.createElement('div');el.id='subBanner';
      const shell=document.querySelector('.shell');
      if(shell)shell.insertBefore(el,shell.firstChild); else document.body.insertBefore(el,document.body.firstChild);
    }
    const pay=this.canPay();
    el.innerHTML='<span class="sb-ic">⏳</span><span class="sb-tx">'+
      T('الاشتراك انتهى'+(t&&t.paid_until?' في '+esc(t.paid_until):'')+' — كل بياناتك موجودة وتقدر تقراها وتصدّرها. الحفظ مقفول لحد التجديد.',
        'Subscription ended'+(t&&t.paid_until?' on '+esc(t.paid_until):'')+' — all your data is here and readable. Saving is off until it is renewed.')+
      '</span>'+(pay?'<a class="btn sec sb-btn" href="'+esc(this.eff().payUrl)+'" target="_blank" rel="noopener">'+T('جدّد','Renew')+'</a>':'')+
      '<button class="btn sec sb-btn" onclick="go(\'sys\',\'lic\')">'+T('الحساب','Account')+'</button>';
  },
  /* the customer's own screen */
  customerCard(){
    const c=this.eff(),st=this.statusLine(),t=SUB.data&&SUB.data.tenant;
    return `<div class="card"><h3>💳 ${T('الاشتراك','Subscription')}</h3>
      <div class="kpis k4" style="margin-bottom:10px">
        <div class="kpi"><small>${T('الباقة','Plan')}</small><b style="font-size:18px">${esc(c.plan||(t&&t.plan)||T('لسه ما اتحددتش','not set'))}</b></div>
        <div class="kpi"><small>${T('السعر','Price')}</small><b style="font-size:18px">${esc(this.priceLabel())}</b></div>
        <div class="kpi"><small>${T('آخر يوم','Paid until')}</small><b style="font-size:18px">${esc(t&&t.paid_until?t.paid_until:'—')}</b></div>
      </div>
      ${st?`<div class="sub-state ${st.tone}">${st.text}</div>`:''}
      ${this.canPay()
        ? `<a class="btn" style="display:inline-block;text-decoration:none" href="${esc(c.payUrl)}" target="_blank" rel="noopener">${T('افتح صفحة الدفع','Open the payment page')}</a>`
        : `<div class="cmuted" style="font-size:12px">${T('الدفع المباشر لسه مش متفعّل. صاحب النظام هيبعتلك لينك الدفع.','Direct payment is not switched on yet. The owner will send you the payment link.')}</div>`}
      ${c.note?`<div class="cmuted" style="font-size:12px;margin-top:8px">${esc(c.note)}</div>`:''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="btn sec" onclick="BILL.togglePay()">${T('دفعت — ارفع إثبات التحويل','Paid — upload the transfer proof')}</button>
      </div>
      ${PAY.open?this.payForm():''}
      ${this.payHistory()}
      <div class="ai-lim" style="margin-top:10px">${T('سعر الاشتراك وطريقة الدفع بيحددهم صاحب النظام، ومفيش أي مبلغ بيتخصم من غير موافقتك.','The owner sets the price and the way to pay, and nothing is charged without your agreement.')}</div>
    </div>`;
  },
  togglePay(){PAY.open=!PAY.open;PAY.err='';PAY.msg='';this.refreshCard()},
  refreshCard(){const h=document.getElementById('billCard');if(h)h.innerHTML=BILL.customerCard()},
  payForm(){
    return `<div class="pay-form">
      <div class="grid">
        <div><label>${T('المبلغ اللي حوّلته','Amount you sent')}</label><input id="pay_amt" class="inp" type="number" step="any" placeholder=""></div>
        <div><label>${T('طريقة الدفع','How you paid')}</label><select id="pay_method" class="inp">
          <option>${T('تحويل بنكي','Bank transfer')}</option>
          <option>${T('إنستاباي','InstaPay')}</option>
          <option>${T('فودافون كاش','Vodafone Cash')}</option>
          <option>${T('محفظة إلكترونية','E-wallet')}</option>
          <option>${T('كاش','Cash')}</option>
        </select></div>
      </div>
      <div style="margin-top:8px"><label>${T('صورة إثبات التحويل (JPG أو PNG، أقصى 5 ميجا)','Proof image (JPG or PNG, up to 5 MB)')}</label>
        <input id="pay_file" class="inp" type="file" accept="image/png,image/jpeg" onchange="PAY.file=(this.files&&this.files[0])||null"></div>
      <div style="margin-top:8px"><label>${T('ملاحظة (اختياري)','Note (optional)')}</label><input id="pay_note" class="inp" placeholder="${T('مثال: حوّلت من حساب الشركة','e.g. sent from the company account')}"></div>
      ${PAY.err?`<div class="pay-err">${esc(PAY.err)}</div>`:''}
      ${PAY.msg?`<div class="pay-ok">${esc(PAY.msg)}</div>`:''}
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
        <button class="btn" onclick="BILL.sendProof()" ${PAY.busy?'disabled':''}>${PAY.busy?T('بيترفع…','uploading…'):T('ارفع الإثبات','Upload the proof')}</button>
        <button class="btn sec" onclick="BILL.togglePay()">${T('إلغاء','cancel')}</button>
      </div>
    </div>`;
  },
  payHistory(){
    const list=PAY.list;
    if(!list||!list.length)return '';
    const word={pending:T('مستني المراجعة','waiting for review'),approved:T('اتفعّل','approved'),rejected:T('اترفض','rejected')};
    return `<div class="pay-list"><b>${T('طلباتك','Your requests')}</b>`+list.slice(0,4).map(r=>`
      <div class="pay-row"><span>${esc(String(r.created_at||'').slice(0,10))} · ${esc(String(r.amount==null?'':r.amount))} · ${esc(r.method||'')}</span>
      <span class="pay-st ${esc(r.status)}">${word[r.status]||esc(r.status)}</span>
      ${r.status==='rejected'&&r.reject_reason?`<div class="pay-why">${T('السبب:','Reason:')} ${esc(r.reject_reason)}</div>`:''}</div>`).join('')+`</div>`;
  },
  async loadPayments(){
    if(typeof cloudReady!=='function'||!cloudReady())return;
    const s=(typeof sessGet==='function')?sessGet():null;
    if(!s||!s.access_token)return;
    try{PAY.list=await rpc('my_payment_requests',{},s.access_token)||[];this.refreshCard()}catch(e){}
  },
  async sendProof(){
    if(PAY.busy)return;
    const val=id=>{const el=document.getElementById(id);return el?el.value:''};
    const amt=Number(val('pay_amt'));
    const file=PAY.file;
    PAY.err='';PAY.msg='';
    if(!file){PAY.err=T('اختار صورة الإثبات الأول.','Pick the proof image first.');this.refreshCard();return}
    if(!/^image\/(png|jpe?g)$/.test(file.type)){PAY.err=T('صور بس (JPG أو PNG).','Images only (JPG or PNG).');this.refreshCard();return}
    if(file.size>5*1024*1024){PAY.err=T('الصورة أكبر من 5 ميجا.','The image is over 5 MB.');this.refreshCard();return}
    const t=SUB.data&&SUB.data.tenant;
    const s=(typeof sessGet==='function')?sessGet():null;
    if(!t||!t.id||!s){PAY.err=T('سجّل الدخول الأول.','Sign in first.');this.refreshCard();return}
    PAY.busy=true;this.refreshCard();
    const ext=(file.type==='image/png')?'png':'jpg';
    const path=t.id+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
    try{
      const up=await fetch(CLOUD.url+'/storage/v1/object/payment-proofs/'+path,{method:'POST',
        headers:{'apikey':CLOUD.anon,'Authorization':'Bearer '+s.access_token,'content-type':file.type,'x-upsert':'false'},
        body:file});
      if(!up.ok){const j=await up.json().catch(()=>({}));throw new Error((j&&(j.message||j.error))||('upload '+up.status))}
      await sbFetch('/rest/v1/payment_requests',{method:'POST',token:s.access_token,prefer:'return=minimal',
        body:{tenant_id:t.id,user_id:s.user.id,amount:isFinite(amt)&&amt>0?amt:null,
              method:val('pay_method'),note:val('pay_note'),proof_path:path,status:'pending'}});
      PAY.busy=false;PAY.open=false;PAY.file=null;
      PAY.msg=T('وصلنا إثباتك، هيتراجع ويتفعّل الاشتراك.','We got your proof; it will be reviewed and the subscription activated.');
      await this.loadPayments();
    }catch(e){
      PAY.busy=false;
      PAY.err=errHuman(e,T('مش قادر أرفع الإثبات دلوقتي — جرّب تاني.','Could not upload the proof right now - try again.'));
    }
    this.refreshCard();
  },
  /* drop the card into a screen and fill it from the server */
  mount(B){
    /* الترخيص بقى له مصدر واحد: النواة الموحّدة (js/lic-core.js) وشاشة
       الترخيص في license2.js. كارت الاشتراك القديم كان بيقرا من مستأجر
       السحابة الفاضي، فكان بيقول «الباقة لسه ما اتحددش · السعر لسه ما
       اتحددش» جنب الشاشة اللي فيها السعر والانتهاء — مصدرين بيتخالفوا. */
    if(typeof window!=='undefined'&&window.TANTAWE_LIC)return;
    const host=document.createElement('div');
    host.id='billCard';
    host.innerHTML=this.customerCard();
    B.appendChild(host);
    this.loadSub().then(()=>{const h=document.getElementById('billCard');if(h)h.innerHTML=BILL.customerCard();BILL.loadPayments()});
  },
  /* the owner's own screen: the one place the number is set */
  ownerView(B){
    const c=this.eff(),signed=(typeof sessGet==='function'&&!!sessGet());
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
        <div class="cmuted" style="font-size:11.5px;margin-top:4px">${this.payHref()
          ?T('دلوقتي: زرار «افتح صفحة الدفع» ظاهر للعميل في شاشة «الحساب والمزامنة» وبيوصل على اللينك ده.','Now: the customer sees an "Open the payment page" button on the account screen, and it opens this link.')
          :T('لو سيبته فاضي، زرار الدفع عند العميل مش هيظهر وهيقول إن اللينك هيوصله.','Left empty, the customer sees no pay button and is told the link will reach them.')}</div></div>
      <div style="margin-top:10px"><label>${T('ملاحظة تظهر للعميل','A note for the customer')}</label>
        <input id="bl_note" class="inp" value="${esc(c.note)}"></div>
      <div class="table-wrap" style="margin-top:12px"><table class="tbl"><thead><tr>
        <th>${T('الباقة','Plan')}</th><th>${T('السعر','Price')}</th><th>${T('العملة','Currency')}</th><th>${T('الدورة','Period')}</th><th></th></tr></thead>
        <tbody>${this.plans().map(p=>`<tr>
          <td>${esc(p.label)}</td>
          <td><input class="inp" type="number" step="any" style="max-width:120px" value="${p.price==null?'':esc(p.price)}" onchange="BILL.setPlan('${esc(p.id)}',{price:(this.value===''?null:Number(this.value))});go('sys','billing')"></td>
          <td>${esc(p.currency||'USD')}</td>
          <td>${esc(this.periodWord(p.period))}</td>
          <td class="cmuted">${esc(this.planLine(p))}</td></tr>`).join('')}</tbody></table></div>
      <div class="cmuted" style="font-size:11.5px;margin-top:4px">${T('دي الأسعار اللي قررتها. عدّلها من هنا — والتعديل بيتحفظ في إعدادات النظام، ولو مسجّل دخول بيتبعت للسيرفر مع الحفظ.','These are your decided prices. Edit them here - they save into the system settings, and go to the server with save when you are signed in.')}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="btn" onclick="billSave()">💾 ${T('احفظ','save')}</button>
        <span class="cmuted" style="font-size:12px;align-self:center">${T('المعروض للعميل دلوقتي:','What the customer sees now:')} <b>${esc(this.priceLabel())}</b></span>
      </div>
      <div class="ai-lim" style="margin-top:10px">${signed?T('السعر بيتحفظ على المشروع، وكل الأجهزة بتقراه من هناك.','The price is saved on the project, and every device reads it from there.'):T('انت مش مسجّل دخول، فالحفظ هيبقى على الجهاز ده بس.','You are not signed in, so this saves on this device only.')}</div>
    </div>`;
  }
};
const SUB={data:null,err:'',loaded:false};
const PAY={open:false,busy:false,msg:'',err:'',list:null,file:null};

async function billSave(){
  const g=id=>{const el=document.getElementById(id);return el?el.value:''};
  const raw=String(g('bl_price')).trim();
  const price=raw===''?null:Number(raw);
  const patch={plan:g('bl_plan').trim(),price:(price!=null&&isFinite(price)&&price>0)?price:null,
    currency:g('bl_cur').trim()||'USD',period:g('bl_per'),payUrl:g('bl_url').trim(),note:g('bl_note').trim()};
  BILL.set(patch);
  const s=(typeof sessGet==='function')?sessGet():null;
  if(s&&s.access_token&&typeof cloudReady==='function'&&cloudReady()){
    try{
      await rpc('owner_set_billing',{p_price:patch.price,p_currency:patch.currency,p_period:patch.period,
        p_plan:patch.plan,p_pay_url:patch.payUrl,p_note:patch.note},s.access_token);
      await BILL.loadSub(true);
    }catch(e){
      if(typeof toast==='function')toast(errHuman(e,T('اتحفظ على الجهاز، ومش قادر أحفظ على السيرفر دلوقتي — جرّب تاني.','Saved on this device; could not save to the server right now - try again.')),'err');
    }
  }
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
