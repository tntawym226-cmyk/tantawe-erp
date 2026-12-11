/* ============================================================
   _fake_sb.js — LOCAL TEST ONLY. Not loaded by index.html.
   A tiny stand-in for PostgREST so the owner console can be
   driven without touching the live Supabase project: three
   customers, their workspaces and an admin_log table, answering
   the same URLs the real client asks for.
   ============================================================ */
(function(){
  const OWNER={id:'11111111-1111-4111-8111-111111111111',email:'owner@tantawe.test'};
  const now=Date.now();
  const iso=ms=>new Date(ms).toISOString();

  function books(n,company,person,opts){
    const d=seed();
    d.settings.name=company;
    d.license={profile:{company,person,phone:'0100'+(1000000+n),email:'c'+n+'@shop.test',activity:'تجارة تجزئة',city:'القاهرة',users:'3 - 5',createdAt:iso(now-30*86400000)},
      start:now-((opts&&opts.trial)||10)*86400000,trialDays:15};
    d.items=[
      {id:'IT-1',code:'A-100',name:'صامولة ١٠ مم',grp:'عام',wh:'المخزن الرئيسي',unit:'قطعة',cost:8,price:12,qty:420,min:50},
      {id:'IT-2',code:'A-101',name:'مفك كهرباء',grp:'عام',wh:'المخزن الرئيسي',unit:'قطعة',cost:140,price:210,qty:18,min:20},
      {id:'IT-3',code:'B-200',name:'خرطوم مياه ١/٢',grp:'عام',wh:'المخزن الرئيسي',unit:'متر',cost:22,price:35,qty:96,min:30}
    ];
    d.customers=[
      {name:'ورشة الأمل',phone:'01001112223',email:'amal@shop.test',addr:'شبرا',limit:5000},
      {name:'مقاولات النصر',phone:'01112223334',email:'nasser@shop.test',addr:'مدينة نصر',limit:12000}
    ];
    d.vendors=[{name:'مصنع الحديد',phone:'01555666777',terms:'30 يوم'}];
    d.channels=[{name:'الخزينة الرئيسية',type:'خزينة',balance:opts&&opts.cash||6840}];
    d.salesInvoices=[
      {id:'INV-1001',dt:'2026-11-18',cust:'ورشة الأمل',item:'صامولة ١٠ مم',qty:100,price:12,disc:0,total:1368,pay:'آجل'},
      {id:'INV-1002',dt:'2026-11-22',cust:'مقاولات النصر',item:'خرطوم مياه ١/٢',qty:40,price:35,disc:0,total:1596,pay:'آجل'},
      {id:'INV-1003',dt:'2026-12-02',cust:'ورشة الأمل',item:'مفك كهرباء',qty:5,price:210,disc:0,total:1197,pay:'نقدي'}
    ];
    /* المستندات بسطور: نفس البيانات بشكل النظام الحالي */
    const line=(item,qty,price)=>({item,qty,price,disc:0,tax:true});
    d.schema=3;
    d.docs=[
      {id:'INV-1001',no:'INV-1001',type:'invoice',date:'2026-11-18',due:'2026-11-18',partner:'ورشة الأمل',lines:[line('صامولة ١٠ مم',100,12)],status:'confirmed',paid:0,pay:'آجل',untaxed:1200,taxTotal:168,total:1368,warehouse:'المخزن الرئيسي',notes:''},
      {id:'INV-1002',no:'INV-1002',type:'invoice',date:'2026-11-22',due:'2026-11-22',partner:'مقاولات النصر',lines:[line('خرطوم مياه ١/٢',40,35)],status:'confirmed',paid:0,pay:'آجل',untaxed:1400,taxTotal:196,total:1596,warehouse:'المخزن الرئيسي',notes:''},
      {id:'INV-1003',no:'INV-1003',type:'invoice',date:'2026-12-02',due:'2026-12-02',partner:'ورشة الأمل',lines:[line('مفك كهرباء',5,210)],status:'confirmed',paid:1197,pay:'نقدي',untaxed:1050,taxTotal:147,total:1197,warehouse:'المخزن الرئيسي',notes:''},
      {id:'INV-0990',no:'INV-0990',type:'invoice',date:'2026-10-09',due:'2026-10-09',partner:'ورشة الأمل',lines:[line('صامولة ١٠ مم',20,12)],status:'draft',paid:0,pay:'آجل',untaxed:240,taxTotal:33.6,total:273.6,warehouse:'المخزن الرئيسي',notes:'مسودة'},
      {id:'BILL-300',no:'BILL-300',type:'bill',date:'2026-11-05',due:'2026-12-05',partner:'مصنع الحديد',lines:[line('خرطوم مياه ١/٢',60,22)],status:'confirmed',paid:0,untaxed:1320,taxTotal:184.8,total:1504.8,warehouse:'المخزن الرئيسي',notes:''}
    ];
    d.collections=[{id:'REC-1',dt:'2026-11-28',cust:'ورشة الأمل',chan:'الخزينة الرئيسية',amt:800}];
    d.journals=[{id:'JE-1',dt:'2026-11-18',dr:'العملاء',cr:'إيرادات المبيعات',amt:1368,desc:'فاتورة INV-1001'}];
    return d;
  }

  const day=86400000;
  const CLIENTS=[
    {id:'aaaaaaaa-0000-4000-8000-000000000001',owner_id:OWNER.id,name:'شركة النيل للتجارة والتوريدات',slug:'nile-trade',status:'active',invite_code:'TNTNILE1',created_at:iso(now-42*day),
      sub_state:'active',sub_ends_at:iso(now+200*day),sub_activated_at:iso(now-10*day),sub_activated_by:OWNER.id},
    {id:'aaaaaaaa-0000-4000-8000-000000000002',owner_id:OWNER.id,name:'مؤسسة الدلتا للمقاولات',slug:'delta-build',status:'active',invite_code:'TNTDLTA2',created_at:iso(now-18*day),
      sub_state:'trial',sub_ends_at:iso(now+3*day),sub_activated_at:null,sub_activated_by:null},
    {id:'aaaaaaaa-0000-4000-8000-000000000003',owner_id:OWNER.id,name:'كافيه الفلفل',slug:'felfel-cafe',status:'paused',invite_code:'TNTFLFL3',created_at:iso(now-3*day),
      sub_state:'active',sub_ends_at:iso(now-5*day),sub_activated_at:iso(now-370*day),sub_activated_by:OWNER.id},
    {id:'aaaaaaaa-0000-4000-8000-000000000004',owner_id:OWNER.id,name:'مطعم البحر',slug:'sea-resto',status:'active',invite_code:'TNTSEA04',created_at:iso(now-400*day),
      sub_state:'active',sub_ends_at:iso(now-40*day),sub_activated_at:iso(now-410*day),sub_activated_by:OWNER.id}
  ];
  const WORKSPACES=[
    {user_id:'bbbbbbbb-0000-4000-8000-000000000001',client_id:CLIENTS[0].id,data:books(1,'شركة النيل للتجارة والتوريدات','محمد تنتوي'),updated_at:iso(now-2*3600000),summary:null},
    {user_id:'bbbbbbbb-0000-4000-8000-000000000002',client_id:CLIENTS[1].id,data:books(2,'مؤسسة الدلتا للمقاولات','سمير عبد الله',{cash:0,trial:13}),updated_at:iso(now-26*3600000),summary:null}
  ];
  const LOG=[
    {id:1,owner_id:OWNER.id,client_id:CLIENTS[0].id,action:'view',changes:{kind:'view'},created_at:iso(now-26*3600000)},
    {id:2,owner_id:OWNER.id,client_id:CLIENTS[0].id,action:'edit',changes:{kind:'fix',table:'items',id:'IT-2',before:{price:200},after:{price:210},reason:'العميل قال السعر اتغير'},created_at:iso(now-25*3600000)}
  ];
  let logSeq=3;

  /* الملخص بيتحسب هنا زي ما التطبيق بيعمله عند المزامنة */
  function summaryOf(d){try{return window.csSummary?csSummary(d):null}catch(e){return null}}
  WORKSPACES.forEach(w=>{w.summary=summaryOf(w.data)});

  const tables={clients:CLIENTS,workspaces:WORKSPACES,admin_log:LOG,owners:[{email:OWNER.email}],store_products:[],store_orders:[]};

  function parse(path){
    const [p,qs]=path.split('?');
    const parts=p.split('/').filter(Boolean); /* rest v1 table */
    const table=parts[2];
    const q=new URLSearchParams(qs||'');
    return {table,q,parts};
  }
  function match(row,q){
    for(const [k,v] of q.entries()){
      if(['select','order','limit','on_conflict','offset'].includes(k))continue;
      const m=String(v).match(/^eq\.(.*)$/);
      if(m){
        const want=decodeURIComponent(m[1]);
        if(String(row[k])!==want)return false;
      }
    }
    return true;
  }
  function pick(row,q){
    const sel=q.get('select');
    if(!sel||sel==='*')return JSON.parse(JSON.stringify(row));
    const out={};
    sel.split(',').forEach(k=>{
      const key=k.trim().split(':')[0];
      if(key.includes('('))return;
      if(row[key]!==undefined)out[key]=row[key];
    });
    return out;
  }
  function sortLimit(rows,q){
    const order=q.get('order');
    if(order){
      const [col,dir]=order.split('.');
      rows=rows.slice().sort((a,b)=>{
        const x=String(a[col]||''),y=String(b[col]||'');
        return dir==='desc'?(x<y?1:x>y?-1:0):(x<y?-1:x>y?1:0);
      });
    }
    const lim=+q.get('limit');
    return lim?rows.slice(0,lim):rows;
  }

  async function fakeFetch(path,o){
    o=o||{};
    await new Promise(r=>setTimeout(r,30));
    if(/^\/auth\/v1\/token/.test(path))throw Object.assign(new Error('fake auth: not used'),{status:400});
    if(/^\/rest\/v1\/rpc\//.test(path)){
      const name=path.split('/').pop();
      if(name==='am_owner')return true;
      if(name==='my_client'){
        /* test hook: ?as=<slug> يعرّف الإيميل ده كعميل معيّن */
        const as=new URLSearchParams(location.search).get('as');
        return as?(CLIENTS.find(c=>c.slug===as)||null):null;
      }
      if(name==='sub_active')return true;
      if(name==='client_activate'){
        const c=CLIENTS.find(x=>x.id===(o.body||{}).cid);
        if(!c)throw Object.assign(new Error('client not found'),{status:400});
        const months=+((o.body||{}).months||12);
        const base=Math.max(c.sub_ends_at?new Date(c.sub_ends_at).getTime():Date.now(),Date.now());
        const from=new Date(base);
        c.sub_state='active';c.sub_ends_at=new Date(base+months*30*86400000).toISOString();
        c.sub_activated_at=iso(Date.now());c.sub_activated_by=OWNER.id;
        LOG.push({id:logSeq++,owner_id:OWNER.id,client_id:c.id,action:'subscription',
          changes:{kind:'subscription',state:'active',months,from:from.toISOString().slice(0,10),to:c.sub_ends_at.slice(0,10),by:OWNER.email},
          created_at:iso(Date.now())});
        return c;
      }
      if(name==='claim_client')return CLIENTS[0];
      if(name==='client_brand')return {name:CLIENTS[0].name,slug:CLIENTS[0].slug,status:'active'};
      return null;
    }
    const {table,q}=parse(path);
    if(!tables[table])throw Object.assign(new Error('relation "public.'+table+'" does not exist'),{status:404,message:'relation "public.'+table+'" does not exist'});
    const method=(o.method||'GET').toUpperCase();
    if(method==='GET'){
      const rows=sortLimit(tables[table].filter(r=>match(r,q)),q);
      return rows.map(r=>pick(r,q));
    }
    if(method==='POST'){
      const body=Array.isArray(o.body)?o.body:[o.body];
      const out=[];
      body.forEach(b=>{
        if(table==='admin_log'){b={id:logSeq++,...b,created_at:iso(Date.now())}}
        if(table==='clients'){b={id:'aaaaaaaa-0000-4000-8000-'+String(Math.random()).slice(2,14),created_at:iso(Date.now()),status:'active',...b}}
        if(table==='workspaces'){
          const ex=tables.workspaces.find(w=>w.user_id===b.user_id);
          if(ex){Object.assign(ex,b);out.push(ex);return}
        }
        tables[table].push(b);out.push(b);
      });
      return o.prefer&&/representation/.test(o.prefer)?out:null;
    }
    if(method==='PATCH'){
      const rows=tables[table].filter(r=>match(r,q));
      rows.forEach(r=>Object.assign(r,o.body,{updated_at:iso(Date.now())}));
      if(!rows.length)throw Object.assign(new Error('no row matched'),{status:406,message:'no row matched'});
      return /representation/.test(o.prefer||'')?rows.map(r=>pick(r,q)):null;
    }
    return null;
  }

  /* الجلسة والحساب: بنسجّل صاحب النظام قبل ما التطبيق يقلع */
  try{
    localStorage.setItem('tantawe_session',JSON.stringify({access_token:'fake-token',refresh_token:'fake-refresh',expires_at:Date.now()+6*3600000,user:{id:OWNER.id,email:OWNER.email}}));
  }catch(e){}
  sbFetch=fakeFetch;
  rpc=function(name,body,token){return sbFetch('/rest/v1/rpc/'+name,{method:'POST',body:body||{},token})};
  /* بيانات صاحب النظام نفسه: نظام صغير مستقل، مش بيانات أي عميل */
  try{
    db=seed();db.session='admin';db.settings.name='TANTAWE — الإدارة';
    db.license={profile:{company:'TANTAWE',person:'محمد تنتوي',phone:'01000000000',email:OWNER.email,activity:'خدمات',city:'القاهرة',users:'1 - 2',createdAt:iso(now)},start:now,trialDays:3650};
  }catch(e){}
  window.__fake={clients:CLIENTS,workspaces:WORKSPACES,log:LOG,tables};
})();
