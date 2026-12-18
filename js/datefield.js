/* ============================================================
   حقل التاريخ بقناع DD/MM/YYYY — برنامج مصري، والمستخدم اللي متصفحه
   en-US كان بيشوف 12/18/2026 في حقل التاريخ الأصلي بتاع المتصفح.
   القيمة المخزنة تفضل ISO (2026-12-18) والقناع للعرض والإدخال بس.
   ============================================================ */
const DF_PH='DD/MM/YYYY';
function dfIsoToMask(iso){
  const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m?(m[3]+'/'+m[2]+'/'+m[1]):'';
}
function dfMaskToIso(txt){
  const m=String(txt||'').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(!m)return null;
  const d=+m[1],mo=+m[2],y=+m[3];
  if(y<1900||y>2200||mo<1||mo>12||d<1)return null;
  const dt=new Date(Date.UTC(y,mo-1,d));
  /* 31/02 و29/02 في سنة مش كبيسة بيرجعوا تاريخ تاني — بنرفضهم */
  if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d)return null;
  return y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');
}
function dfMaskTyping(el){
  const d=String(el.value||'').replace(/\D/g,'').slice(0,8);
  let out=d.slice(0,2);
  if(d.length>2)out+='/'+d.slice(2,4);
  if(d.length>4)out+='/'+d.slice(4);
  el.value=out;
  const iso=dfMaskToIso(out);
  el.dataset.iso=iso||'';
  el.classList.toggle('err',out.length===10&&!iso);
  if(out.length===10&&!iso&&typeof fieldError==='function')fieldError(el,T('تاريخ غير صالح','Invalid date'));
  if(iso&&typeof fieldClear==='function')fieldClear(el);
}
function dfBind(el){
  if(!el||el.__dfb)return; el.__dfb=1;
  /* القيمة الأولية بتيجي ISO في value= */
  const initAttr=el.getAttribute('value')||'';
  if(!el.dataset.iso&&/^\d{4}-\d{2}-\d{2}/.test(initAttr)){el.dataset.iso=initAttr.slice(0,10);el.value=dfIsoToMask(initAttr)}
  /* أي onchange مضمّن بياخد this.value — لازم ياخده ISO مش القناع */
  const orig=el.getAttribute('onchange');
  if(orig){
    el.removeAttribute('onchange');
    el.addEventListener('change',()=>{
      const shown=el.value; el.value=el.dataset.iso||'';
      try{ (new Function(orig)).call(el) }catch(e){ console.error('df onchange',e) }
      el.value=shown;
    });
  }
  el.setAttribute('placeholder',DF_PH);
  el.setAttribute('inputmode','numeric'); el.setAttribute('maxlength','10');
  el.addEventListener('input',()=>dfMaskTyping(el));
  el.addEventListener('blur',()=>{
    if(!el.value)return;
    const iso=dfMaskToIso(el.value);
    if(!iso){ if(typeof fieldError==='function')fieldError(el,T('تاريخ غير صالح — استخدم يوم/شهر/سنة','Invalid date - use DD/MM/YYYY')) }
    else{ el.dataset.iso=iso; el.value=dfIsoToMask(iso); el.classList.remove('err') }
  });
}
function dfScan(root){
  (root||document).querySelectorAll('input.date-mask').forEach(dfBind);
}
document.addEventListener('DOMContentLoaded',()=>dfScan());
setInterval(()=>dfScan(),1500);   /* الشاشات بتترسم بعد كده، والفحص خفيف */
