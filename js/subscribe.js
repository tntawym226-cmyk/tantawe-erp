/* ============================================================
   الاشتراك: تجربة، ساري، منتهي — والرابط واللوجين بتاع كل عميل
   Subscription: trial, active, expired; one link and one login
   per customer, and a write gate that never takes the data away.
   ============================================================ */
const SUB={client:null,sub:null,loaded:false,err:'',busy:false,guard:false};
/* سبعة أيام سماح بعد تاريخ الانتهاء: العميل يكمّل شغله ويقفل اللي فاتحه،
   وبعدهم يبقى للقراءة والتصدير بس. */
const GRACE_DAYS=7;

/* ---------- الحالة ---------- */
function subCompute(c){
  if(!c)return {state:'none',ends:'',daysLeft:null,graceLeft:null,activatedAt:'',activatedBy:''};
  const raw=String(c.sub_state||'trial');
  const end=c.sub_ends_at?new Date(c.sub_ends_at):null;
  const has=end&&!isNaN(end);
  const nowMs=Date.now();
  const graceEnd=has?end.getTime()+GRACE_DAYS*86400000:null;
  let state;
  if(!has||end.getTime()>nowMs)state=(raw==='active'?'active':'trial');
  else if(nowMs<=graceEnd)state='grace';
  else state='expired';
  const daysLeft=has?Math.max(0,Math.ceil((end.getTime()-nowMs)/86400000)):null;
  const graceLeft=(state==='grace')?Math.max(0,Math.ceil((graceEnd-nowMs)/86400000)):null;
  return {
    state,
    ends:has?end.toISOString().slice(0,10):'',
    daysLeft,
    graceLeft,
    activatedAt:c.sub_activated_at?String(c.sub_activated_at):'',
    activatedBy:c.sub_activated_by||''
  };
}
function subStateLabel(s){
  return s==='active'?T('ساري','Active'):s==='grace'?T('سماح','Grace'):s==='expired'?T('منتهي','Expired'):s==='trial'?T('تجربة','Trial'):T('مش مربوط','Not linked');
}
function subPill(s){
  const kind=s==='active'?'on':(s==='expired'?'off':(s==='grace'?'warn':''));
  return `<span class="pill ${kind}">${esc2(subStateLabel(s))}</span>`;
}

/* ---------- تحميل حالة العميل ---------- */
async function subLoad(){
  if(SUB.busy)return;
  SUB.busy=true;SUB.err='';
  try{
    const s=await accEnsure();
    if(!s||!s.user){SUB.loaded=true;return}
    const c=await rpc('my_client',{},s.access_token).catch(()=>null);
    SUB.client=c||null;
    SUB.sub=subCompute(c);
    SUB.loaded=true;
    subPaint();
    subLinkGuard();
  }catch(e){SUB.err=e.message;SUB.loaded=true}
  finally{SUB.busy=false}
}
/* جوه وضع الدعم بنحكم على اشتراك العميل اللي فاتحينه، مش على اشتراكنا */
function subCurrent(){
  if(typeof OWN!=='undefined'&&OWN.support&&OWN.support.sub)return OWN.support.sub;
  return SUB.sub||{state:'none'};
}
function subBlocked(){return subCurrent().state==='expired'}

/* ---------- الشريط واللافتة ---------- */
function subPaint(){
  try{
    const b=document.querySelector('#licBadge');
    const sub=subCurrent();
    if(b&&sub.state&&sub.state!=='none'){
      if(sub.state==='active'){
        b.className='lic-badge';
        b.textContent='✅ '+T('مشترك','Subscribed')+(sub.daysLeft!=null?' — '+sub.daysLeft+' '+T('يوم','days'):'');
        b.title=T('الاشتراك ساري حتى ','Active until ')+(sub.ends||'—');
        b.onclick=()=>subInfo();
      }else if(sub.state==='grace'){
        b.className='lic-badge warn';
        b.textContent='⏳ '+T('سماح','Grace')+(sub.graceLeft!=null?' — '+sub.graceLeft+' '+T('يوم','days'):'');
        b.title=T('الاشتراك خلص وفاضل أيام سماح','The subscription has ended and the grace days are running');
        b.onclick=()=>subInfo();
      }else if(sub.state==='expired'){
        b.className='lic-badge warn';
        b.textContent='⛔ '+T('الاشتراك خلص','Subscription ended');
        b.onclick=()=>subInfo();
      }
    }
    subBanner();
  }catch(e){}
}
function subBanner(){
  const main=document.querySelector('#main');
  if(!main)return;
  const old=document.querySelector('#subNote');
  const sub=subCurrent();
  if(sub.state!=='expired'&&sub.state!=='grace'){if(old)old.remove();return}
  if(old)return;
  const d=document.createElement('div');
  d.id='subNote';d.className='lic-note';
  d.style.borderColor='#b45309';
  if(sub.state==='grace'){
    const n=sub.graceLeft==null?GRACE_DAYS:sub.graceLeft;
    d.innerHTML=`⏳ <b>${T('الاشتراك خلص.','Your subscription has ended.')}</b> `+
      T('فاضل '+n+' يوم تقدر تشتغل فيهم عادي وتخلّص أي مستندات مفتوحة. بعد كده بياناتك كلها تفضل موجودة وتقدر تقراها وتصدّرها، بس مش هينفع تضيف مستندات جديدة لحد ما تجدد.','You have '+n+' days left to keep working normally and finish anything you have open. After that everything you have stays here and you can read and export it, but you cannot add new documents until you renew.')+
      ` <button class="btn sec" style="padding:6px 12px" onclick="subInfo()">${T('التجديد','Renew')}</button>`;
  }else{
    d.innerHTML=`⛔ <b>${T('الاشتراك خلص.','Your subscription has ended.')}</b> `+
      T('بياناتك كلها موجودة زي ما هي، وتقدر تقراها وتصدّرها في أي وقت، بس مش هينفع تضيف مستندات جديدة لحد ما تجدد.','Everything you have is still here: you can read it and export it any time. You just cannot add new documents until it is renewed.')+
      ` <button class="btn sec" style="padding:6px 12px" onclick="subInfo()">${T('التجديد','Renew')}</button>`;
  }
  main.insertBefore(d,main.firstChild);
}
function subInfo(){
  const sub=subCurrent();
  const m=document.querySelector('#modal');
  if(!m)return;
  const row=(k,v)=>`<tr><td style="color:var(--mut)">${esc2(k)}</td><td><b>${v}</b></td></tr>`;
  m.innerHTML=`<div style="max-width:460px;text-align:right">
    <h3 style="margin:0 0 6px">${T('حالة الاشتراك','Subscription')}</h3>
    <table class="tbl"><tbody>
      ${row(T('الحالة','State'),subPill(sub.state))}
      ${row(T('ينتهي في','Ends on'),sub.ends?esc2(csDate(sub.ends)):'—')}
      ${sub.state==='grace'?row(T('أيام السماح الباقية','Grace days left'),(sub.graceLeft==null?GRACE_DAYS:sub.graceLeft)+' '+T('يوم','days')):''}
      ${sub.state!=='grace'&&sub.daysLeft!=null?row(T('باقي','Days left'),sub.daysLeft+' '+T('يوم','days')):''}
    </tbody></table>
    <div class="ai-lim" style="margin:12px 0">${T('بعد انتهاء الاشتراك فيه ٧ أيام تقدر تشتغل فيهم عادي. بعدهم بياناتك تفضل زي ما هي وتقدر تقراها وتصدّرها. للتجديد تواصل معنا.','After the end date there are seven days in which you can keep working normally. After that your data stays exactly as it is and you can read and export it. To renew, get in touch with us.')}</div>
    <div class="r"><button class="btn" onclick="document.querySelector('#modal').classList.add('hidden')">${T('تمام','Close')}</button></div></div>`;
  m.classList.remove('hidden');
}

/* ---------- الباب: الرابط واللوجين ---------- */
/* كل عميل عنده رابطه؛ لو حد فتح رابط شركة تانية بحسابه، بنقوله ونوديه رابطه
   هو، عشان محدش يلاقي نفسه في مكان مش بتاعه. */
function subLinkGuard(){
  const slug=typeof CLIENT_SLUG!=='undefined'?CLIENT_SLUG:'';
  const mine=SUB.client&&SUB.client.slug?String(SUB.client.slug):'';
  const old=document.querySelector('#linkGuard');
  const mismatch=!!(slug&&mine&&slug!==mine);
  if(!mismatch){if(old)old.remove();SUB.guard=false;return}
  SUB.guard=true;
  if(old)return;
  const own=location.origin+location.pathname+'?c='+encodeURIComponent(mine);
  const d=document.createElement('div');
  d.id='linkGuard';
  d.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(5,13,12,.94);display:grid;place-items:center;padding:20px';
  d.innerHTML=`<div class="card" style="max-width:520px;text-align:right">
    <h3 style="margin:0 0 6px">${T('الرابط ده مش بتاع حسابك','This link is not your account')}</h3>
    <div class="ai-lim" style="margin:0 0 12px">${T('انت مسجّل دخول بحساب مربوط بشركة تانية. كل شركة ليها رابطها وحسابها، وبياناتك مش هتفتح من هنا.','You are signed in to an account that belongs to a different company. Every company has its own link and its own login, and your books do not open from here.')}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn" onclick="location.href='${own}'">${T('افتح رابط شركتي','Open my company link')}</button>
      <button class="btn sec" onclick="accSignOut()">${T('تسجيل الخروج','Sign out')}</button>
    </div></div>`;
  document.body.appendChild(d);
}

/* ---------- منع الكتابة وقت الانتهاء ---------- */
function subWall(){
  const m=document.querySelector('#modal');
  if(!m)return;
  m.innerHTML=`<div style="max-width:440px;text-align:right">
    <div style="font-size:34px">⛔</div>
    <h3 style="margin:0 0 6px">${T('الاشتراك خلص','Subscription ended')}</h3>
    <div class="ai-lim" style="margin:0 0 12px">${T('بياناتك كلها موجودة زي ما هي، وتقدر تقراها وتصدّرها في أي وقت، بس مش هينفع تضيف مستندات جديدة لحد ما تجدد.','Everything you have is still here: you can read it and export it any time. You just cannot add new documents until it is renewed.')}</div>
    <div class="r"><button class="btn" onclick="subInfo();document.querySelector('#modal').classList.add('hidden')">${T('التجديد','Renew')}</button>
      <button class="btn sec" onclick="document.querySelector('#modal').classList.add('hidden')">${T('تمام','Close')}</button></div></div>`;
  m.classList.remove('hidden');
}
/* كل مدخل بيكتب في الدفاتر يمر من هنا */
function subGuardWrite(fn){
  return function(){
    if(subBlocked()){subWall();return false}
    return fn.apply(this,arguments);
  };
}
(function(){
  ['openRecordForm','docConfirmSave','docSaveDraft','posCheckout','expSave','actSave','crmLeadSave','reconSave','userSave','stockPostMove','scPost','depPostNow']
    .forEach(name=>{
      const fn=window[name];
      if(typeof fn!=='function')return;
      window[name]=subGuardWrite(fn);
    });
})();

/* ---------- تفعيل من لوحة المالك ---------- */
async function subActivate(clientId,months){
  const s=await accEnsure();
  if(!s||!s.user){toast(T('سجّل الدخول الأول','Sign in first'),'bad');return false}
  try{
    const row=await rpc('client_activate',{cid:clientId,months:months||12},s.access_token);
    if(typeof CONSOLE!=='undefined'){CONSOLE.msg=T('اتفعّل الاشتراك ١٢ شهر واتسجل في السجل','Activated for 12 months and written to the log');CONSOLE.err=''}
    return row||true;
  }catch(e){
    if(typeof CONSOLE!=='undefined'){CONSOLE.err=/function|does not exist|schema cache/i.test(String(e.message))
      ? T('دالة التفعيل لسه مش موجودة — شغّل ملف الإعداد.','The activation function is not in the database yet. Run the setup file.')
      : T('التفعيل ماحصلش: ','Activation failed: ')+e.message;}
    return false;
  }
}

/* ---------- تركيب ---------- */
try{
  const __licPaint=licPaint;
  licPaint=function(){__licPaint();subPaint()};
}catch(e){}
try{
  const __render=render;
  render=function(){__render();try{subPaint()}catch(e){}};
}catch(e){}
try{
  const __boot=boot;
  boot=function(){__boot();if(!SUB.loaded)setTimeout(()=>subLoad(),300)};
}catch(e){}
window.__sub={load:subLoad,state:subCurrent,blocked:subBlocked,activate:subActivate,compute:subCompute};
