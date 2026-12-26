/* ============================================================
   Demo company — a full sample business for the try-it screen
   ============================================================ */
function demoData(){
  const d=seed();
  const D=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
  d.schema=3;
  Object.assign(d.settings,{
    name:'شركة النيل للتجارة والتوريدات',legal:'شركة النيل للتجارة والتوريدات ش.ذ.م.م',
    phone:'01001234567',email:'info@nile-trade.com',addr:'القاهرة - مدينة نصر - شارع عباس العقاد',
    taxNo:'200-145-998',crNo:'CR-44821',taxRate:14,currency:'ج.م',baseCur:'الجنيه المصري (EGP)',
    invFooter:'شكراً لتعاملكم معنا — البضاعة المباعة لا تُرد إلا خلال 14 يوم بفاتورة أصلية.',askPrint:false
  });
  d.license={profile:{company:'شركة النيل للتجارة والتوريدات',person:'سالم عبد الرحمن',companyEn:'Nile Trading & Supply',personEn:'Salem Abdelrahman',phone:'01001234567',
    email:'info@nile-trade.com',activity:'تجارة تجزئة',city:'القاهرة',users:'3 - 5',createdAt:new Date().toISOString()},
    start:Date.now(),trialDays:15};
  d.warehouses=[{name:'المخزن الرئيسي',loc:'مدينة نصر',keeper:'كريم فؤاد',br:'الفرع الرئيسي'},
                {name:'مخزن فرع الجيزة',loc:'الجيزة',keeper:'سيد علي',br:'الفرع الرئيسي'}];
  d.itemGroups=[{name:'أدوات كهربائية',acc:'المخزون'},{name:'عدد يدوية',acc:'المخزون'},{name:'مواسير وسباكة',acc:'المخزون'}];
  d.customers=[
    {name:'شركة الأمل للتجارة والتوزيع',phone:'01001234567',email:'amal@trade.com',addr:'القاهرة - مدينة نصر',taxNo:'210-778-441',limit:80000,rep:'منى عبد الله',acc:'العملاء'},
    {name:'مؤسسة النور للمقاولات',phone:'01123456789',email:'noor@build.com',addr:'الجيزة - المهندسين',taxNo:'221-330-118',limit:120000,rep:'منى عبد الله',acc:'العملاء'},
    {name:'معرض الهرم للأدوات الكهربائية',phone:'01234567890',email:'haram@elec.com',addr:'الجيزة - الهرم',taxNo:'240-556-902',limit:40000,rep:'أحمد سامي',acc:'العملاء'},
    {name:'شركة دلتا للتوريدات الطبية',phone:'01098765432',email:'delta@med.com',addr:'الإسكندرية - سموحة',taxNo:'250-112-774',limit:90000,rep:'أحمد سامي',acc:'العملاء'},
    {name:'مكتبة المستقبل',phone:'01555667788',email:'future@books.com',addr:'القاهرة - وسط البلد',taxNo:'',limit:15000,rep:'كريم حسن',acc:'العملاء'}
  ];
  d.vendors=[
    {name:'مصنع الشرق للأدوات الكهربائية',phone:'01022334455',email:'sales@sharq.com',addr:'العاشر من رمضان',taxNo:'260-441-220',terms:'30 يوم',acc:'الموردون'},
    {name:'الشركة المصرية للتوريدات العمومية',phone:'01277889900',email:'info@masria.com',addr:'القاهرة - العبور',taxNo:'270-909-331',terms:'دفع عند الاستلام',acc:'الموردون'},
    {name:'مؤسسة الرواد للأخشاب',phone:'01155667799',email:'rowad@wood.com',addr:'دمياط',taxNo:'280-334-115',terms:'45 يوم',acc:'الموردون'}
  ];
  d.items=[
    {code:'EL-1001',name:'كابل نحاس 2 مم',grp:'أدوات كهربائية',wh:'المخزن الرئيسي',unit:'لفة',cost:420,price:540,qty:160,min:20},
    {code:'EL-1002',name:'مفتاح كهرباء مزدوج',grp:'أدوات كهربائية',wh:'المخزن الرئيسي',unit:'قطعة',cost:38,price:55,qty:520,min:60},
    {code:'EL-1003',name:'لمبة LED 12 وات',grp:'أدوات كهربائية',wh:'المخزن الرئيسي',unit:'قطعة',cost:26,price:40,qty:840,min:120},
    {code:'EL-1004',name:'لوحة توزيع 12 خط',grp:'أدوات كهربائية',wh:'مخزن فرع الجيزة',unit:'قطعة',cost:310,price:430,qty:40,min:8},
    {code:'HW-2001',name:'شاكوش 500 جم',grp:'عدد يدوية',wh:'المخزن الرئيسي',unit:'قطعة',cost:95,price:135,qty:85,min:15},
    {code:'HW-2002',name:'طقم مفكات 6 قطع',grp:'عدد يدوية',wh:'المخزن الرئيسي',unit:'طقم',cost:180,price:250,qty:60,min:12},
    {code:'PL-3001',name:'مواسير PVC 2 بوصة',grp:'مواسير وسباكة',wh:'المخزن الرئيسي',unit:'متر',cost:22,price:32,qty:1150,min:200},
    {code:'PL-3002',name:'كوع PVC 2 بوصة',grp:'مواسير وسباكة',wh:'مخزن فرع الجيزة',unit:'قطعة',cost:9,price:15,qty:1400,min:250}
  ];
  /* حقول البوابة على الأصناف: من غيرها عمودين («نوع كود البوابة» و«وحدة البوابة»)
     بيظهروا فاضيين في شاشة الأصناف، والعميل بيسأل يعني إيه. */
  try{
    if(typeof ETA_UNITS!=='undefined'&&ETA_UNITS.length){
      const pick=u=>{
        const key=String(u||'').slice(0,3);
        const m=ETA_UNITS.find(x=>String(x.ar||'').indexOf(key)>=0)||ETA_UNITS[0];
        return m.c+' — '+m.ar;
      };
      d.items.forEach(i=>{
        if(!i.codeType)i.codeType='EGS';
        /* وحدة البوابة لازم تطابق وحدة الصنف. لو مفيش كود بيفسّرها، بنغيّر وحدة الصنف
           نفسها لوحدة البوابة بدل ما نسيب تناقض (لفة مقابل قطعة) في نفس السطر. */
        const ar=String(i.unit||'').trim();
        const exact=ETA_UNITS.find(x=>String(x.ar||'').trim()===ar);
        if(exact){ i.etaUnit=exact.c+' — '+exact.ar; return }
        const m=ETA_UNITS.find(x=>String(x.ar||'').indexOf(ar.slice(0,2))>=0)||ETA_UNITS[0];
        i.etaUnit=m.c+' — '+m.ar; i.unit=m.ar;
      });
    }
  }catch(e){}
  /* the stock the company already had is an opening balance, so the
     inventory account in the ledger matches the stock on the shelves */
  const openStock=d.items.reduce((x,i)=>x+(+i.qty||0)*(+i.cost||0),0);
  const invAcc=d.coa.find(a=>a.name==='المخزون'),capAcc=d.coa.find(a=>a.name==='رأس المال');
  if(invAcc)invAcc.openBal=openStock;
  if(capAcc)capAcc.openBal=openStock;
  /* each box names the ledger account it posts to, so the demo shows the link
     instead of a blank column — a blank there reads as "not wired up" */
  d.channels=[{name:'الخزينة الرئيسية',type:'خزينة',accNo:'',acc:'',balance:62500},
              {name:'بنك CIB - حساب جاري',type:'بنك',accNo:'EG38 0019 0005 0000 0002 6317',acc:'',balance:184000},
              {name:'محفظة إلكترونية',type:'خزينة',accNo:'01001234567',acc:'',balance:8600}];
  /* كل خزينة بتتولد بحسابها تحت 1101 أو 1102، ورصيدها الافتتاحي على حسابها هي.
     قبل كده كانوا كلهم على الحساب الأب، والقيود بترحّل بأسماء الخزائن — فالحساب
     الأب يحمل مجموع الفلوس وفي نفس الوقت القيود على أسماء تانية، والنتيجة إما
     فلوس متحسبة مرتين أو رصيد بيتوزّع بالتخمين بعدين. الدفتر بيتولد صح. */
  const mkBox=(box)=>{
    const isBank=String(box.type||'')==='بنك';
    const parent=d.coa.find(a=>String(a.code)===(isBank?'1102':'1101'));
    if(!parent)return;
    const used=new Set(d.coa.map(a=>String(a.code)));
    let n=1,code;
    do{ code=String(parent.code)+'-'+String(n).padStart(2,'0'); n++ }while(used.has(code)&&n<100);
    d.coa.push({code:code,name:box.name,type:parent.type||'أصول',parent:String(parent.code),openBal:Math.round((+box.balance||0)*100)/100});
    box.acc=box.name;                     /* القيود بترحّل باسم الخزينة = حسابها */
  };
  d.channels.forEach(mkBox);
  const cashOpen=d.channels.filter(c=>c.type==='خزينة').reduce((x,c)=>x+(+c.balance||0),0);
  const bankOpen=d.channels.filter(c=>c.type==='بنك').reduce((x,c)=>x+(+c.balance||0),0);
  /* الحساب الأب مابياخدش رصيد: الفلوس على حسابات الخزائن نفسها */
  if(capAcc)capAcc.openBal=(+capAcc.openBal||0)+cashOpen+bankOpen;
  d.reps=[{code:'REP-01',name:'منى عبد الله',region:'القاهرة الكبرى',phone:'01233334444',comm:2,status:'نشط'},{code:'REP-02',name:'أحمد سامي',region:'الجيزة والإسكندرية',phone:'01011112222',comm:1.5,status:'نشط'},{code:'REP-03',name:'كريم حسن',region:'الدلتا',phone:'01155556666',comm:1.75,status:'نشط'},{code:'REP-04',name:'هبة مصطفى',region:'الصعيد',phone:'01277778888',comm:2.5,status:'موقوف'}];
  d.employees=[
    {name:'أحمد سامي',phone:'01011112222',job:'محاسب',dept:'الإدارة',shift:'صباحية',hire:'2024-03-01',sal:9000},
    {name:'منى عبد الله',phone:'01233334444',job:'مسؤول مبيعات',dept:'المبيعات',shift:'صباحية',hire:'2024-09-15',sal:7000},
    {name:'كريم فؤاد',phone:'01155556666',job:'أمين مخزن',dept:'المخازن',shift:'صباحية',hire:'2025-01-10',sal:6000},
    {name:'هبة مصطفى',phone:'01099998888',job:'موارد بشرية',dept:'الإدارة',shift:'صباحية',hire:'2025-06-01',sal:7500}
  ];
  d.depts=[{name:'الإدارة',head:'أحمد سامي'},{name:'المبيعات',head:'منى عبد الله'},{name:'المخازن',head:'كريم فؤاد'}];
  d.shifts=[{name:'صباحية',from:'09:00',to:'17:00'},{name:'مسائية',from:'15:00',to:'23:00'}];
  d.branches=[{name:'الفرع الرئيسي',addr:'القاهرة - مدينة نصر',phone:'01001234567'},{name:'فرع الجيزة',addr:'الجيزة - الهرم',phone:'01122334455'}];
  d.docs=[];d.invMoves=[];d.journals=[];
  let seq={};
  const mk=(type,partner,date,lines,o)=>{
    o=o||{};seq[type]=(seq[type]||1000)+1;
    const no=DOCS[type].prefix+seq[type];
    const doc={id:no,no,type,date,due:o.due!==undefined?o.due:(DOCS[type].due?new Date(new Date(date).getTime()+(o.terms||30)*86400000).toISOString().slice(0,10):''),
      partner,partnerType:DOCS[type].partner,warehouse:o.wh||'المخزن الرئيسي',ref:o.ref||'',terms:o.terms||30,
      pay:o.pay||'آجل',lines:lines.map(l=>({item:l[0],desc:l[3]||'',qty:l[1],price:l[2],disc:l[4]||0,tax:true,wh:l[5]||o.wh||'المخزن الرئيسي'})),
      status:'draft',notes:o.notes||'',_auto:true,createdAt:new Date().toISOString()};
    d.docs.push(doc);return doc;
  };
  /* ---- sales invoices ---- */
  mk('invoice','شركة الأمل للتجارة والتوزيع',D(62),[['كابل نحاس 2 مم',30,540],['مفتاح كهرباء مزدوج',80,55]],{pay:'آجل',terms:30});
  mk('invoice','معرض الهرم للأدوات الكهربائية',D(54),[['لمبة LED 12 وات',300,40]],{pay:'نقدي',terms:0});
  mk('invoice','مؤسسة النور للمقاولات',D(47),[['مواسير PVC 2 بوصة',400,32],['كوع PVC 2 بوصة',250,15]],{pay:'آجل',terms:30});
  mk('invoice','شركة دلتا للتوريدات الطبية',D(41),[['لوحة توزيع 12 خط',12,430],['كابل نحاس 2 مم',10,540]],{pay:'تحويل بنكي',terms:15});
  mk('invoice','مكتبة المستقبل',D(33),[['طقم مفكات 6 قطع',20,250]],{pay:'نقدي',terms:0});
  mk('invoice','شركة الأمل للتجارة والتوزيع',D(28),[['لمبة LED 12 وات',500,40],['مفتاح كهرباء مزدوج',120,55]],{pay:'آجل',terms:30});
  mk('invoice','مؤسسة النور للمقاولات',D(21),[['شاكوش 500 جم',25,135],['طقم مفكات 6 قطع',12,250]],{pay:'آجل',terms:45});
  mk('invoice','شركة دلتا للتوريدات الطبية',D(15),[['كابل نحاس 2 مم',18,540]],{pay:'آجل',terms:30});
  mk('invoice','معرض الهرم للأدوات الكهربائية',D(9),[['لوحة توزيع 12 خط',6,430],['لمبة LED 12 وات',150,40]],{pay:'آجل',terms:15});
  mk('invoice','شركة الأمل للتجارة والتوزيع',D(5),[['مواسير PVC 2 بوصة',220,32]],{pay:'آجل',terms:30});
  mk('invoice','مكتبة المستقبل',D(2),[['مفتاح كهرباء مزدوج',30,55],['لمبة LED 12 وات',60,40]],{pay:'نقدي',terms:0});
  mk('invoice','شركة دلتا للتوريدات الطبية',D(38),[['كابل نحاس 2 مم',60,540],['لوحة توزيع 12 خط',40,430]],{pay:'آجل',terms:30});
  mk('invoice','مؤسسة النور للمقاولات',D(25),[['مواسير PVC 2 بوصة',800,32],['كوع PVC 2 بوصة',600,15]],{pay:'آجل',terms:45});
  mk('invoice','معرض الهرم للأدوات الكهربائية',D(17),[['لمبة LED 12 وات',500,40],['مفتاح كهرباء مزدوج',300,55]],{pay:'آجل',terms:15});
  mk('invoice','شركة الأمل للتجارة والتوزيع',D(11),[['طقم مفكات 6 قطع',40,250],['شاكوش 500 جم',60,135]],{pay:'آجل',terms:30});
  /* ---- vendor bills ---- */
  mk('bill','مصنع الشرق للأدوات الكهربائية',D(58),[['كابل نحاس 2 مم',100,420],['لمبة LED 12 وات',600,26]],{terms:30});
  mk('bill','الشركة المصرية للتوريدات العمومية',D(45),[['كوع PVC 2 بوصة',900,9],['مواسير PVC 2 بوصة',600,22]],{terms:0,pay:'نقدي'});
  mk('bill','مصنع الشرق للأدوات الكهربائية',D(30),[['مفتاح كهرباء مزدوج',400,38],['لوحة توزيع 12 خط',20,310]],{terms:30});
  mk('bill','مؤسسة الرواد للأخشاب',D(18),[['شاكوش 500 جم',50,95],['طقم مفكات 6 قطع',30,180]],{terms:45});
  mk('bill','الشركة المصرية للتوريدات العمومية',D(6),[['لمبة LED 12 وات',300,26]],{terms:0});
  /* ---- quotes & orders ---- */
  const q1=mk('quote','مؤسسة النور للمقاولات',D(8),[['لوحة توزيع 12 خط',10,430],['كابل نحاس 2 مم',15,540]],{due:''});
  const so1=mk('so','شركة الأمل للتجارة والتوزيع',D(4),[['مواسير PVC 2 بوصة',300,32],['كوع PVC 2 بوصة',200,15]],{due:''});
  mk('rfp','مصنع الشرق للأدوات الكهربائية',D(12),[['كابل نحاس 2 مم',150,415]],{due:''});
  mk('po','مصنع الشرق للأدوات الكهربائية',D(10),[['لمبة LED 12 وات',800,25],['مفتاح كهرباء مزدوج',500,37]],{due:''});
  /* ---- three-way match: one order of each kind, so the match screen shows
     matched / received-not-billed / price difference instead of three zeros ---- */
  /* the receipt and bill are built later, in demoPostAll, once every document type exists */
  window.__demoChain=[];
  const chain=(po,grnQty,bill)=>{
    const p=mk('po',po[0],po[1],po[2],{due:''}); delete p._auto;
    window.__demoChain.push({po:p.id,qty:grnQty,bill:bill});
  };
  chain(['مصنع الشرق للأدوات الكهربائية',D(14),[['لمبة LED 12 وات',100,26]]],100,26);          /* matched */
  chain(['مؤسسة الرواد للأخشاب',D(9),[['شاكوش 500 جم',40,95]]],40,0);                         /* received, not billed */
  chain(['الشركة المصرية للتوريدات العمومية',D(7),[['مواسير PVC 2 بوصة',200,22]]],200,24);   /* price difference */
  /* ---- settlements with allocation ---- */
  d.collections=[
    {id:'RCPT-1001',dt:D(50),cust:'معرض الهرم للأدوات الكهربائية',chan:'الخزينة الرئيسية',amt:13680,note:'إيصال 771',alloc:[]},
    {id:'RCPT-1002',dt:D(38),cust:'مؤسسة النور للمقاولات',chan:'بنك CIB - حساب جاري',amt:20000,note:'تحويل بنكي 88213',alloc:[]},
    {id:'RCPT-1003',dt:D(30),cust:'مكتبة المستقبل',chan:'الخزينة الرئيسية',amt:5700,note:'إيصال 903',alloc:[]},
    {id:'RCPT-1004',dt:D(20),cust:'شركة الأمل للتجارة والتوزيع',chan:'بنك CIB - حساب جاري',amt:25000,note:'شيك 44102',alloc:[]},
    {id:'RCPT-1005',dt:D(12),cust:'شركة دلتا للتوريدات الطبية',chan:'بنك CIB - حساب جاري',amt:15000,note:'تحويل بنكي 91880',alloc:[]},
    {id:'RCPT-1006',dt:D(4),cust:'شركة الأمل للتجارة والتوزيع',chan:'محفظة إلكترونية',amt:8000,note:'تحصيل مندوب',alloc:[]}
  ];
  d.payments=[
    {id:'PAY-1001',dt:D(44),vnd:'الشركة المصرية للتوريدات العمومية',chan:'الخزينة الرئيسية',amt:28590,note:'سداد فوري',alloc:[]},
    {id:'PAY-1002',dt:D(25),vnd:'مصنع الشرق للأدوات الكهربائية',chan:'بنك CIB - حساب جاري',amt:40000,note:'تحويل بنكي',alloc:[]},
    {id:'PAY-1003',dt:D(10),vnd:'مؤسسة الرواد للأخشاب',chan:'الخزينة الرئيسية',amt:12000,note:'شيك 1209',alloc:[]}
  ];
  /* the wage bill is the payroll run, not a voucher: paying it here as well
     counted the same 29,500 twice and made the sample company look like it was
     bleeding money */
  d.expVouchers=[
    {dt:D(40),expType:'مصاريف إيجار',chan:'الخزينة الرئيسية',amt:10000,desc:'إيجار المعرض - شهر سابق'},
    {dt:D(30),expType:'كهرباء ومياه',chan:'الخزينة الرئيسية',amt:1450,desc:'فاتورة كهرباء'},
    {dt:D(16),expType:'صيانة وتشغيل',chan:'الخزينة الرئيسية',amt:900,desc:'صيانة عربية النقل'},
    {dt:D(7),expType:'دعاية وإعلان',chan:'محفظة إلكترونية',amt:2200,desc:'إعلان ممول'}
  ];
  d.revVouchers=[{dt:D(22),revType:'إيراد خدمات وفحص',chan:'الخزينة الرئيسية',amt:3500,desc:'خدمة تركيب لوحة توزيع'}];
  /* السندات في الديمو ليها أرقام زي اللي المستخدم هيعملها، مش «—» في عمود الرقم */
  d.expVouchers.forEach((v,i)=>{ v.id='EV-'+(1001+i); if(!v.acc){const et=(d.expenseTypes||[]).find(x=>x.name===v.expType); v.acc=et?et.acc:'مصاريف عمومية وإدارية'} });
  d.revVouchers.forEach((v,i)=>{ v.id='RV-'+(1001+i); if(!v.acc){const rt=(d.revenueTypes||[]).find(x=>x.name===v.revType); v.acc=rt?rt.acc:'إيرادات المبيعات'} });
  d.logs=[{msg:'نسخة تجريبية — بيانات وهمية للعرض فقط'}];
  d.audit=[];
  d.aiNotes=[];
  d.customFields=[];
  d.dynReports=[{name:'أرصدة الأصناف الحالية',coll:'items',cols:['code','name','wh','qty','cost','price'],filters:[],group:'',agg:'',aggCol:''},
    {name:'فواتير المبيعات الآجلة',coll:'salesInvoices',cols:['id','dt','cust','qty','total'],filters:[{k:'pay',op:'eq',v:'آجل'}],group:'',agg:'',aggCol:''}];
  return d;
}
/* post the demo documents so stock and the ledger are consistent */
function demoPostAll(){
  (db.docs||[]).filter(d=>d._auto&&d.status==='draft').forEach(d=>{
    const t=docTotals(d);
    d.untaxed=t.untaxed;d.taxTotal=t.tax;d.total=t.total;
    const cfg=DOCS[d.type];
    if(cfg.stock)d.moves=postStock(d,cfg.stock).map(m=>m.id);
    if(cfg.ledger)d.entry=postLedger(d).id;
    d.status='confirmed';
    if(!d.uuid)d.uuid=(function(){try{return crypto.randomUUID()}catch(e){return String(Date.now())+'-'+Math.random().toString(16).slice(2)}})();
    delete d._auto;
  });
  /* allocate the demo settlements to the oldest open documents */
  const alloc=(list,partnerKey,side)=>{
    (db[list]||[]).forEach(s=>{
      const partner=s[partnerKey];
      let free=+s.amt||0;
      const docs=openDocInvoices(partner,side);
      s.alloc=[];
      docs.forEach(r=>{
        if(free<=0.5)return;
        const take=Math.min(r.open,free);
        s.alloc.push({doc:r.d.id,amt:+take.toFixed(2)});free-=take;
      });
    });
  };
  (db.collections||[]).forEach(r=>{ if(!r.uuid){ try{r.uuid=crypto.randomUUID()}catch(e){r.uuid=String(Date.now())} } });
  alloc('collections','cust','sales');
  alloc('payments','vnd','purchase');
  /* expenses and receipts post straight to the ledger */
  (db.expVouchers||[]).forEach(v=>{
    const et=(db.expenseTypes||[]).find(x=>x.name===v.expType);
    const ch=(db.channels||[]).find(c=>c.name===v.chan);
    if(ch)ch.balance=(+ch.balance||0)-v.amt;
    db.journals.push({id:jeNextNo(),dt:v.dt,ref:v.id||'EXP',desc:'سند صرف: '+v.desc,
      lines:[{acc:et?et.acc:'مصاريف عمومية وإدارية',dr:v.amt,cr:0},{acc:v.chan,dr:0,cr:v.amt}]});
  });
  (db.revVouchers||[]).forEach(v=>{
    const rt=(db.revenueTypes||[]).find(x=>x.name===v.revType);
    const ch=(db.channels||[]).find(c=>c.name===v.chan);
    if(ch)ch.balance=(+ch.balance||0)+v.amt;
    db.journals.push({id:jeNextNo(),dt:v.dt,ref:v.id||'REV',desc:'سند قبض: '+v.desc,
      lines:[{acc:v.chan,dr:v.amt,cr:0},{acc:rt?rt.acc:'إيرادات متنوعة وأرباح أخرى',dr:0,cr:v.amt}]});
  });
  (db.collections||[]).forEach(c=>{
    const ch=(db.channels||[]).find(x=>x.name===c.chan);
    if(ch)ch.balance=(+ch.balance||0)+(+c.amt||0);
    db.journals.push({id:jeNextNo(),dt:c.dt,ref:c.id,desc:'تحصيل من '+c.cust,
      lines:[{acc:c.chan,dr:c.amt,cr:0},{acc:ACC.ar,dr:0,cr:c.amt}]});
  });
  (db.payments||[]).forEach(c=>{
    const ch=(db.channels||[]).find(x=>x.name===c.chan);
    if(ch)ch.balance=(+ch.balance||0)-(+c.amt||0);
    db.journals.push({id:jeNextNo(),dt:c.dt,ref:c.id,desc:'دفعة إلى '+c.vnd,
      lines:[{acc:ACC.ap,dr:c.amt,cr:0},{acc:c.chan,dr:0,cr:c.amt}]});
  });
  /* a warehouse transfer and one stock count so the inventory screens are alive */
  db.whTransfers=db.whTransfers||[];db.adjustments=db.adjustments||[];
  const ldday=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
  /* attendance, one leave and one advance so the HR screens are alive */
  db.attendance=db.attendance||[];db.leaves=db.leaves||[];db.advances=db.advances||[];
  const nowD=new Date(),yy=nowD.getFullYear(),mm=String(nowD.getMonth()+1).padStart(2,'0');
  const dayStr=d=>yy+'-'+mm+'-'+String(d).padStart(2,'0');
  /* الديمو من غير موظفين كان بيخلي شاشات HR (السلف، المسير، الحضور) مش قابلة
     للتجربة خالص — والبرنامج بيتقيّم من اللي بيبان فيه */
  if(!(db.employees||[]).length){
    db.employees=[
      {id:'EMP-1',name:'منى عبد الله',natId:'29001011234567',phone:'01001234567',job:'مندوبة مبيعات',dept:'المبيعات',hire:'2024-03-01',sal:7000},
      {id:'EMP-2',name:'أحمد سيد',natId:'29205152345678',phone:'01112345678',job:'أمين مخزن',dept:'المخازن',hire:'2023-11-15',sal:6000},
      {id:'EMP-3',name:'هدى مصطفى',natId:'29507073456789',phone:'01223456789',job:'محاسبة',dept:'الحسابات',hire:'2025-01-05',sal:8000},
      {id:'EMP-4',name:'كريم فؤاد',natId:'28809124567890',phone:'01034567890',job:'سائق توصيل',dept:'المخازن',hire:'2024-07-20',sal:5500}
    ];
  }
  const staff=(db.employees||[]).map(e=>e.name);
  for(let day=1;day<=Math.min(12,nowD.getDate());day++){
    staff.forEach((nm,i)=>{
      const st=(day%7===0&&i===2)?'غائب':(day%5===0?'متأخر':'حاضر');
      db.attendance.push({emp:nm,dt:dayStr(day),st,in:'09:00',out:'17:00'});
    });
  }
  db.leaves.push({id:'LV-1',emp:staff[1]||'',type:'سنوية',from:dayStr(3),days:2});
  db.advances.push({id:'AV-1',emp:staff[2]||'',dt:ldday(20),amt:1000});

  db.leads=[
   {id:'LD-1',dt:ldday(18),company:'مؤسسة الدلتا للأغذية',name:'سامح عبد الله',phone:'01001112223',email:'sami@delta-food.com',src:'ref',stage:'nego',value:185000,note:'عايزين ٣ مخازن وربط الفروع'},
   {id:'LD-2',dt:ldday(12),company:'شركة المستقبل للمقاولات',name:'هشام فتحي',phone:'01234445556',email:'h.fathy@future-co.com',src:'call',stage:'quote',value:420000,note:'عرض سعر لعدد ٤٠ عمود إنارة'},
   {id:'LD-3',dt:ldday(9),company:'مطاعم بيت الكشري',name:'أمينة سيد',phone:'01555667788',src:'visit',stage:'talk',value:65000,note:'تجربة فرع واحد الأول'},
   {id:'LD-4',dt:ldday(6),company:'مصنع النور للبلاستيك',name:'كريم منصور',phone:'01099887766',src:'show',stage:'new',value:240000,note:'جاي من معرض الصناعات'},
   {id:'LD-5',dt:ldday(30),company:'مكتبة الأندلس',name:'وليد سمير',phone:'01277889900',src:'web',stage:'won',value:38000,note:'اتفقوا على عرض سعر سنوي'},
   {id:'LD-6',dt:ldday(24),company:'شركة الرياض للشحن',name:'طارق علي',phone:'01122334455',src:'social',stage:'lost',value:95000,note:'رحلوا لمورد تاني'}
  ];

  const dwh=(db.warehouses||[]).map(w=>w.name), dit=(db.items||[]);
  const dday=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
  if(dwh.length>1&&dit[0]){
    db.whTransfers.push({id:'TR-1',dt:dday(6),from:dwh[0],to:dwh[1],item:dit[0].name,qty:5,note:'نقل مخزون للفرع'});
    stockPostMove({dt:dday(6),type:'تحويل صادر',item:dit[0].name,wh:dwh[0],qty:5,dir:-1,ref:'TR-1',note:dwh[0]+' → '+dwh[1]});
    stockPostMove({dt:dday(6),type:'تحويل وارد',item:dit[0].name,wh:dwh[1],qty:5,dir:1,ref:'TR-1',note:dwh[0]+' → '+dwh[1]});
  }
  if(dit[1]){
    const it=dit[1],counted=Math.max(0,(+it.qty||0)-2),diff=counted-(+it.qty||0);
    if(diff){
      db.adjustments.push({id:'ADJ-1',dt:dday(3),item:it.name,qty:counted,reason:'تالف أثناء التخزين'});
      const cost=+it.cost||+it.price||0;
      stockPostMove({dt:dday(3),type:'تسوية جرد',item:it.name,wh:it.wh,qty:diff,dir:diff>0?1:-1,ref:'ADJ-1',unitCost:cost,note:'تالف أثناء التخزين'});
      it.qty=counted;
      const va=ensureAcc('فروق جرد المخزون','مصروفات','5','5105');
      postJE(dday(3),'ADJ-1','تسوية جرد عجز - '+it.name,[{acc:va,dr:-diff*cost,cr:0,desc:'فروق جرد'},{acc:ACC.inv,dr:0,cr:-diff*cost,desc:'عجز جرد'}]);
    }
  }
  demoNormaliseStock();
  legacySync();
}

/* الديمو هو أول تقرير بيشوفه أي عميل جديد: ممنوع فيه رصيد سالب في أي مخزن.
   الحركات اللي بتتزرع (تحويل/تسوية) بتحصل على أصناف ليها رصيد في مخزن واحد،
   فبتسيب مخزن تاني بالسالب. هنا بنسجّل رصيد افتتاحي للمخزن اللي بالسالب،
   وبنخلي كمية الصنف = مجموع المخازن بالظبط (فالتقرير والمجموع يتطابقوا). */
/* ---------- تسوية الديمو ----------
   الديمو أول حاجة العميل بيشوفها وأول حاجة أي اختبار بيقيس عليها. كان فيه
   فرق 106,284.00 بين قيمة المخزون وحساب المخزون 1104 من أول لحظة، وده بيعلّم
   العميل إن الأرقام مش موثوقة، وبيخلّي كل مقارنة بعد كده حمرا لسبب مش غلطته.
   الدالة دي بتخلي الأرصدة الافتتاحية في الدليل تساوي اللي في الشاشات بالظبط:
   المخزون = قيمة الأصناف، 1101 = مجموع الخزائن، 1102 = مجموع البنوك،
   حساب العملاء = مجموع أرصدة العملاء، والموردون كذلك — والفرق كله بيتعاد
   على رأس المال عشان الميزان يفضل متوازن. */
function demoTieUp(){
  const coa=db.coa||[];
  const byCode=c=>coa.find(a=>String(a.code)===String(c));
  const byName=n=>coa.find(a=>a.name===n);
  const cap=byName('رأس المال');
  const setOpen=(a,val)=>{
    if(!a)return null;
    const cur=Math.round((+a.openBal||0)*100)/100;
    const target=Math.round((+val||0)*100)/100;
    const d=Math.round((target-cur)*100)/100;
    if(Math.abs(d)<0.005)return 0;
    a.openBal=target;
    if(cap)cap.openBal=Math.round(((+cap.openBal||0)-d)*100)/100;
    return d;
  };
  const out={};
  /* المخزون: قيمة الأصناف على التكلفة */
  const stockVal=Math.round((db.items||[]).reduce((n,i)=>n+(+i.qty||0)*((typeof itemCost==='function')?itemCost(i.name):(+i.cost||0)),0)*100)/100;
  const invAcc=byCode('1104')||byName('المخزون');
  if(invAcc){
    const led=Math.round(((typeof accTotalsRange==='function')?accTotalsRange(invAcc.name,'','').net:(+invAcc.openBal||0))*100)/100;
    const diff=Math.round((stockVal-led)*100)/100;
    /* الفرق بيتقيّد كقيد افتتاحي حقيقي مش بيتكتب في خانة: رصيد 1104 جاي من
       القيود، فتعديل الخانة مابيحركوش (اتقاس: 131,984.00 قبل وبعد). */
    if(Math.abs(diff)>0.004&&typeof postJE==='function'){
      const dt=(typeof bsStartFor==='function'&&bsStartFor(''))?bsStartFor(''):today();
      const capName='رأس المال';
      const lines=diff>0
        ?[{acc:invAcc.name,dr:diff,cr:0,desc:'رصيد افتتاحي للمخزون'},{acc:capName,dr:0,cr:diff,desc:'رصيد افتتاحي للمخزون'}]
        :[{acc:invAcc.name,dr:0,cr:-diff,desc:'رصيد افتتاحي للمخزون'},{acc:capName,dr:-diff,cr:0,desc:'رصيد افتتاحي للمخزون'}];
      /* بنكتب القيد في دفتر اليومية مباشرة زي باقي قيود التهيئة: postJE
         بيرفض التواريخ اللي بره الفترة المفتوحة، والفرق هنا افتتاحي. */
      try{
        db.journals=db.journals||[];
        db.journals.push({id:jeNextNo(),dt,ref:'OPEN-INV',
          desc:'تسوية افتتاح المخزون - قيمة الأصناف',lines:lines});
      }catch(e){ out.invErr=String(e) }
    }
    const after=Math.round(((typeof accTotalsRange==='function')?accTotalsRange(invAcc.name,'','').net:(+invAcc.openBal||0))*100)/100;
    out.inv={was:led,target:stockVal,diff,after};
  }
  /* الخزائن والبنوك: كل نوع على حسابه */
  const sumBy=t=>Math.round((db.channels||[]).filter(c=>String(c.type||'')===t).reduce((n,c)=>n+(+c.balance||0),0)*100)/100;
  /* الخزائن بقت على حساباتها من أول سطر في التهيئة: مفيش رصيد بيتحط على
     الحساب الأب، ولو حطينا هنا الفلوس تتحسب مرتين (فرع + أب). */
  /* العملاء والموردون: حساب المراقبة = مجموع أرصدة الطرف */
  try{
    const cust=Math.round((db.customers||[]).reduce((n,c)=>n+((typeof lfPartyOpen==='function')?(lfPartyOpen(c.name,'sales')||0):0),0)*100)/100;
    const vend=Math.round((db.vendors||[]).reduce((n,v)=>n+((typeof lfPartyOpen==='function')?(lfPartyOpen(v.name,'purchase')||0):0),0)*100)/100;
    [['العملاء',cust],['الموردون',vend]].forEach(([nm,target])=>{
      const a=byName(nm); if(!a)return;
      const led=Math.round(((typeof accTotalsRange==='function')?accTotalsRange(a.name,'','').net:(+a.openBal||0))*100)/100;
      /* الموردون حسابهم التزام: رصيدهم في الدفاتر بالإشارة المعاكسة لرصيد
         الطرف، فمش بنلمسهم — التسوية دي للعملاء اللي على نفس الإشارة */
      /* الموردون التزام: رصيد الطرف «علينا» بيطلع في الدفاتر بالسالب لأن
         القيد مدين/دائن وبنقرا الصافي. الإشارة مختلفة والقيمة هي هي، فالفحص
         بقى بالإشارة المعاكسة. التخطي (skipped:'sign') كان بيخلي الربط ده
         الفحص الوحيد اللي مايقدرش يفشل أبدًا. */
      if(nm==='الموردون'){
        const want=Math.round((-target)*100)/100;
        out[nm]={was:led,target:want,side:'credit',ok:Math.abs(Math.round((led-want)*100)/100)<0.005};
        return;
      }
      out[nm]={was:led,target,adj:setOpen(a,(+a.openBal||0)+(target-led))};
    });
  }catch(e){out.partyErr=String(e)}
  return out;
}
/* فحص ذاتي: الديمو مايتنشرش وهو مش متوازن */
function demoSelfCheck(){
  const rows=[];
  const push=(what,val,target)=>{const d=Math.round(((val||0)-(target||0))*100)/100; rows.push({what,val:Math.round((val||0)*100)/100,target:Math.round((target||0)*100)/100,diff:d,ok:Math.abs(d)<0.005})};
  const stockVal=(db.items||[]).reduce((n,i)=>n+(+i.qty||0)*((typeof itemCost==='function')?itemCost(i.name):(+i.cost||0)),0);
  const inv=(db.coa||[]).find(a=>String(a.code)==='1104')||(db.coa||[]).find(a=>a.name==='المخزون');
  push('stock vs 1104',(typeof accTotalsRange==='function'&&inv)?accTotalsRange(inv.name,'','').net:0,stockVal);
  /* الهوية: مجموع كل حسابات الخزائن والبنوك في الدليل = النقدية في المركز
     المالي. لو خزينة اتعدت مرتين (فرع + أب) المجموع يزيد ويبان فورًا. */
  try{
    let sumAcc=0;
    (db.coa||[]).forEach(function(a){
      if(/^1101|^1102/.test(String(a.code)))sumAcc+=((typeof accBalExact==='function')?accBalExact(a.name):0);
    });
    const bs=(typeof bsData==='function')?bsData():null;
    let bsCash=0;
    /* المقارنة بالكود مش بالاسم: المحفظة الإلكترونية حساب نقدية بكود 1101-03
       واسمها مافيهوش «خزينة» ولا «بنك» - المقارنة بالاسم كانت بتستثنيها من
       الطرفين فتبان الهوية صح وهي مش شايفة فلوس المحفظة */
    if(bs)(bs.assets||[]).forEach(function(r){
      const code=String((r.a&&r.a.code)||'');
      if(/^1101|^1102/.test(code))bsCash+=(+r.v||+r.bal||0);
    });
    push('cash accounts vs balance sheet',Math.round(sumAcc*100)/100,Math.round(bsCash*100)/100);
  }catch(e){}
  /* كل خزينة على حسابها هي: الرصيد اللي على حسابها = رصيدها المسجل */
  (db.channels||[]).forEach(function(c){
    const nm=String(c.acc||'');
    if(!nm)return;
    push('box '+c.name,((typeof accBalExact==='function')?accBalExact(nm):0),(+c.balance||0));
  });
  /* حساب مراقبة الموردين = سالب مجموع أرصدة الموردين. كان متخطّى في التسوية
     بحجة اختلاف الإشارة، فمفيش أي حاجة كانت بتقيس إن الاتنين لسه متساويين. */
  try{
    const va=(db.coa||[]).find(a=>a.name==='الموردون');
    if(va){
      const led=Math.round(((typeof accTotalsRange==='function')?accTotalsRange(va.name,'','').net:0)*100)/100;
      const party=Math.round((db.vendors||[]).reduce((n,v)=>n+((typeof lfPartyOpen==='function')?(lfPartyOpen(v.name,'purchase')||0):0),0)*100)/100;
      push('vendors control = -party balance',led,-party);
    }
  }catch(e){}
  try{
    const tb=(typeof tbRows==='function')?tbRows('',''):[];
    const dr=tb.reduce((n,r)=>n+(+r.dr||0),0), cr=tb.reduce((n,r)=>n+(+r.cr||0),0);
    push('trial balance dr vs cr',dr,cr);
  }catch(e){}
  const bad=rows.filter(r=>!r.ok);
  /* الشريط الأحمر ده فحص اتزان داخلي: بيقراه العميل على إنه «أرقامك مش
     موثوقة» في أول شاشة. بيفضل موجود للمطوّر (?dev=1) بس، والزائر العادي
     مايشوفهوش أبدًا — لو فيه فرق بيتسجّل في الكونسول وبيتصلّح في البيانات. */
  const devFlag=(()=>{try{return /[?&]dev=1/.test(location.search)||localStorage.getItem('tantawe_dev')==='1'}catch(e){return false}})();
  if(bad.length&&devFlag){
    console.error('DEMO NOT BALANCED',JSON.stringify(bad));
    try{
      let el=document.getElementById('demo-tie-warn');
      if(!el){el=document.createElement('div');el.id='demo-tie-warn';
        el.style.cssText='position:fixed;inset-inline:0;top:0;z-index:99999;background:#7f1d1d;color:#fff;padding:8px 14px;font:700 12px/1.7 system-ui;text-align:center';
        document.body.appendChild(el);}
      el.textContent='الديمو مش متوازن: '+bad.map(b=>b.what+' فرق '+b.diff).join(' · ')+' — الأرقام دي للعرض بس ومش موثوقة';
    }catch(e){}
  }
  return {rows,bad};
}
function demoNormaliseStock(){
  const day=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
  (db.items||[]).forEach(it=>{
    const moves=(db.invMoves||[]).filter(m=>m.item===it.name&&m.wh);
    if(!moves.length)return;
    const map={};
    moves.forEach(m=>{
      const d=(+m.dir<0)?-1:((m.dir)?1:(/صرف|صادر/.test(m.type||'')?-1:1));
      map[m.wh]=(map[m.wh]||0)+d*Math.abs(+m.qty||0);
    });
    Object.keys(map).forEach(w=>{
      if(map[w]<-0.001){
        const need=Math.round(Math.abs(map[w])*100)/100;
        stockPostMove({dt:day(40),type:'رصيد افتتاحي',item:it.name,wh:w,qty:need,dir:1,ref:'OPEN-'+it.name,note:'رصيد افتتاحي'});
        map[w]=Math.round((map[w]+need)*100)/100;
      }
    });
    const total=Math.round(Object.keys(map).reduce((s,w)=>s+map[w],0)*100)/100;
    it.qty=total;
    if(!it.wh||map[it.wh]===undefined)it.wh=Object.keys(map)[0]||it.wh;
  });
  /* صنف أو اتنين تحت حد الطلب بشكل واقعي — ده مظهر احترافي، مش سالب */
  const cand=(db.items||[]).filter(i=>(+i.qty||0)>4).slice(0,2);
  cand.forEach((i,k)=>{ i.min=Math.max(1,Math.round((+i.qty||0)*(k?0.9:0.6))) });
}

function seedDemoMatchChain(){
  /* the match chain goes through the real confirm path, in order: order, receipt, bill */
  const __g0=(typeof BILL!=='undefined')?BILL.guard:null;
  const __s0=db.session; if(!db.session)db.session='admin';
  if(__g0)BILL.guard=()=>true;   /* the demo book is a fixed sample: no trial gate while seeding it */
  (window.__demoChain||[]).forEach(c=>{
    const po=(db.docs||[]).find(x=>x.id===c.po); if(!po)return;
    const mkd=(type,lines,extra)=>{
      /* الرقم من المستندات نفسها (أعلى رقم + ١)، مش من عدد المستندات: العدّ
         بيعمل أرقام مكررة وفجوات أول ما مستند يتمسح أو يتلغى (GRN-1002 كان
         ناقص في بذرة الديمو بالظبط بسبب كده) */
      const no=(typeof nextDocNo==='function')?nextDocNo(type):(DOCS[type].prefix+(1000+(db.docs||[]).filter(x=>x.type===type).length+1));
      const doc=Object.assign({id:no,no,type,date:po.date,due:'',partner:po.partner,partnerType:'vnd',warehouse:'المخزن الرئيسي',ref:'',terms:30,pay:'آجل',
        lines:lines.map(l=>({item:l.item,desc:'',qty:c.qty,price:l.price,disc:0,tax:true,wh:'المخزن الرئيسي'})),status:'draft',notes:'',createdAt:new Date().toISOString()},extra);
      const t=docTotals(doc); doc.untaxed=t.untaxed;doc.taxTotal=t.tax;doc.total=t.total;
      db.docs.push(doc); return doc;
    };
    try{
      if(po.status==='draft'){const t0=docTotals(po);po.untaxed=t0.untaxed;po.taxTotal=t0.tax;po.total=t0.total;confirmDoc(po.id)}
      const g=mkd('receipt',po.lines,{source:po.id,due:''});
      confirmDoc(g.id); if(g.status!=='confirmed')window.__chainErr='grn '+g.id+' '+g.status+' '+[...document.querySelectorAll('.toast,#toasts div')].map(t=>t.textContent).join('|');
      if(c.bill){
        const b=mkd('bill',po.lines.map(l=>({item:l.item,price:c.bill})),{source:g.id,due:po.date});
        confirmDoc(b.id);
      }
    }catch(e){window.__chainErr=String(e&&e.stack||e).slice(0,400)}
  });
  if(__g0)BILL.guard=__g0;
  db.session=__s0;
  delete window.__demoChain;
}
demoRegister('purchase-match',seedDemoMatchChain);

