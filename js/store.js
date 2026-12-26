/* ================= تخزين الدفتر: IndexedDB =================
   localStorage سقفه حوالي ٥ ميجا للـ origin كله، والقياس على الحي: الكتابة
   بتترفض عند ~٣٧٥٠ مستند (٤٩٢٨ KB). يعني عميل في السنة التانية بيحس إن
   البرنامج بيرفض يحفظ. IndexedDB بيسع مئات الميجابايت.

   الترحيل آمن بالترتيب ده:
     ١. نقرا الدفتر من localStorage.
     ٢. نكتبه في IndexedDB.
     ٣. نقراه تاني من IndexedDB ونقارن بصمة المحتوى.
     ٤. بعد المطابقة بس: علامة «اتنقل» في localStorage.
   لو اتقطع في أي خطوة، العلامة مااتكتبتش، والصفحة الجاية بترجع تقرا من
   localStorage وتعيد المحاولة. النسخة القديمة مابتتمسحش هنا خالص — مسحها
   خطوة منفصلة بعد ما الجديدة تثبت. */

const IDB_NAME='tantawe-books', IDB_STORE='books', IDB_VER=1;

function idbOpen(){
  return new Promise((res,rej)=>{
    let r;
    try{ r=indexedDB.open(IDB_NAME,IDB_VER) }catch(e){ return rej(e) }
    r.onupgradeneeded=()=>{ const d=r.result; if(!d.objectStoreNames.contains(IDB_STORE))d.createObjectStore(IDB_STORE,{keyPath:'key'}) };
    r.onsuccess=()=>res(r.result);
    r.onerror=()=>rej(r.error||new Error('idb'));
  });
}
function idbPut(key,json){
  return idbOpen().then(d=>new Promise((res,rej)=>{
    const tx=d.transaction(IDB_STORE,'readwrite');
    tx.objectStore(IDB_STORE).put({key,json,at:Date.now(),bytes:json.length});
    tx.oncomplete=()=>res(true); tx.onerror=()=>rej(tx.error||new Error('idb-put')); tx.onabort=()=>rej(tx.error||new Error('idb-abort'));
  }));
}
function idbGet(key){
  return idbOpen().then(d=>new Promise((res,rej)=>{
    const tx=d.transaction(IDB_STORE,'readonly');
    const q=tx.objectStore(IDB_STORE).get(key);
    q.onsuccess=()=>res(q.result||null); q.onerror=()=>rej(q.error||new Error('idb-get'));
  }));
}

const movedFlag=k=>'tantawe_idb_'+String(k||'local');
const bookMoved=k=>{ try{ return localStorage.getItem(movedFlag(k))==='1' }catch(e){ return false } };
const markMoved=k=>{ try{ localStorage.setItem(movedFlag(k),'1'); return true }catch(e){ return false } };

/* بصمة المحتوى: نفس الدالة اللي البرنامج بيستخدمها لبصمة الدفتر */
function bookFingerprint(json){
  const s=String(json||'');
  if(typeof bookSigOf==='function'){ try{ return bookSigOf(JSON.parse(s)) }catch(e){} }
  let h=5381; for(let i=0;i<s.length;i++)h=((h*33)^s.charCodeAt(i))>>>0; return 'len'+s.length+'-'+h.toString(36);
}

/* الترحيل: بيرجع {ok, why, bytes} */
async function storeMigrate(lsKey,tenantKey){
  try{
    if(bookMoved(tenantKey))return {ok:true,why:'already'};
    const raw=localStorage.getItem(lsKey);
    if(!raw)return {ok:true,why:'nothing-to-move'};
    await idbPut(tenantKey,raw);
    const back=await idbGet(tenantKey);
    if(!back||!back.json)return {ok:false,why:'read-back-empty'};
    if(bookFingerprint(back.json)!==bookFingerprint(raw))return {ok:false,why:'fingerprint-mismatch'};
    markMoved(tenantKey);
    return {ok:true,why:'moved',bytes:raw.length};
  }catch(e){ return {ok:false,why:String((e&&e.message)||e)} }
}
