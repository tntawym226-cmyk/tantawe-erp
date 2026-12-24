/* ---------- حالة الرفع لكل مستند ----------
   المستند بيتولد على الجهاز الأول، وبعدين بيوصل السحابة. الفرق بين الاتنين
   مش بيبان في الدفتر نفسه، فبنحتفظ بمجموعة المستندات اللي اتأكد إنها وصلت —
   لكل كتاب على حدة، في التخزين المحلي، مش في الدفتر. */
function syncKey(){ try{ return 'tantawe_pushed_'+String((db&&db.tenantKey)||'local') }catch(e){ return 'tantawe_pushed_local' } }
function syncPushedSet(){
  try{
    const raw=localStorage.getItem(syncKey());
    if(raw===null){
      /* أول مرة بعد التحديث: الدفتر ده غالبًا مرفوع بالفعل (له نسخة سحابية).
         بنعتبر اللي فيه مرفوع، مش بنقول للمستخدم إن ٤٧٢ مستند لسه مرفوعين. */
      const hasCloud=!!((db.license&&db.license.rev)||(db.license&&db.license.syncAt));
      const ids=hasCloud?(db.docs||[]).map(d=>String(d&&d.id)).filter(Boolean):[];
      localStorage.setItem(syncKey(),JSON.stringify(ids));
      return new Set(ids);
    }
    const a=JSON.parse(raw||'[]'); return new Set(Array.isArray(a)?a:[]);
  }catch(e){ return new Set() }
}
function syncMarkPushed(){
  try{ localStorage.setItem(syncKey(),JSON.stringify((db.docs||[]).map(d=>String(d&&d.id)).filter(Boolean))); }catch(e){}
  try{ window.__syncConflict=0 }catch(e){}
}
function syncCloudOn(){ try{ return !!(typeof cloudReady==='function'&&cloudReady()&&sessGet()) }catch(e){ return false } }
function syncUnsentDocs(){
  if(!syncCloudOn())return [];
  const s=syncPushedSet();
  return (db.docs||[]).filter(d=>d&&d.status!=='cancelled'&&!s.has(String(d.id)));
}
function docUpState(d){
  if(!d||!syncCloudOn())return null;
  const s=syncPushedSet();
  if(s.has(String(d.id)))return 'synced';
  if(window.__syncConflict)return 'conflict';
  return (db.license&&db.license.pendingPush)?'pending':'local';
}
function upMark(d){
  const st=docUpState(d);
  if(!st||st==='synced')return '';
  if(st==='conflict')return ' <span class="upmark conflict" title="'+T('متعارض — الشغل ده مش على السحابة، والسحابة اتغيرت من جهاز تاني','Conflict - this work is not on the cloud and the cloud moved on another device')+'">⚠️</span>';
  return ' <span class="upmark" title="'+T('لسه مرفوعش — محفوظ على الجهاز','Not uploaded yet - saved on this device')+'">☁️</span>';
}
function upCountText(n){
  if(!n)return '';
  return T(' · '+n+' مستند لسه مرفوع',' · '+n+' not uploaded yet');
}
function syncPushNow(){
  try{
    if(!syncCloudOn()){ toast(T('مفيش حساب متصل — الرفع محتاج تسجيل دخول','No account connected - uploading needs a sign-in'),'warn'); return }
    toast(T('بيرفع…','Uploading…'),'warn');
    cloudPush().then(()=>{ syncMarkPushed(); accPaint('synced'); toast(T('اترفع','Uploaded'),'ok'); try{render()}catch(e){} })
      .catch(e=>{ if(String(e&&e.message)==='conflict'){ window.__syncConflict=1; accPaint('error'); cloudConflictAsk(); return }
        accPaint('error'); toast(errHuman(e,T('الرفع فشل — جرّب تاني','Upload failed - try again')),'bad') });
  }catch(e){ try{ toast(String(e&&e.message||e),'bad') }catch(_){} }
}
