/* Gym Moon — on-device gym manager. Data lives in this browser's IndexedDB. */
'use strict';
(function(){
const APP_VERSION='2.0.0';
/* ---------- helpers ---------- */
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const FA='۰۱۲۳۴۵۶۷۸۹',AR='٠١٢٣٤٥٦٧٨٩';
const toFa=s=>String(s==null?'':s).replace(/\d/g,d=>FA[d]);
const toEn=s=>String(s==null?'':s).replace(/[۰-۹]/g,d=>FA.indexOf(d)).replace(/[٠-٩]/g,d=>AR.indexOf(d));
const n2=n=>Number(n||0).toLocaleString('fa-IR');
const money=n=>n2(Math.round(n||0))+' تومان';
const parseNum=s=>{const v=toEn(s).replace(/[^\d.\-]/g,'');const n=v===''?0:Number(v);return isFinite(n)?n:0};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const pad=n=>String(n).padStart(2,'0');
const normName=s=>toEn(String(s||'')).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s‌‏‎]+/g,' ').trim().toLowerCase();

/* ---------- Jalali ---------- */
function g2j(gy,gm,gd){const g=[0,31,59,90,120,151,181,212,243,273,304,334];const gy2=gm>2?gy+1:gy;let days=355666+365*gy+Math.floor((gy2+3)/4)-Math.floor((gy2+99)/100)+Math.floor((gy2+399)/400)+gd+g[gm-1];let jy=-1595+33*Math.floor(days/12053);days%=12053;jy+=4*Math.floor(days/1461);days%=1461;if(days>365){jy+=Math.floor((days-1)/365);days=(days-1)%365}let jm,jd;if(days<186){jm=1+Math.floor(days/31);jd=1+days%31}else{jm=7+Math.floor((days-186)/30);jd=1+(days-186)%30}return[jy,jm,jd]}
function j2g(jy,jm,jd){jy+=1595;let days=-355668+365*jy+Math.floor(jy/33)*8+Math.floor((jy%33+3)/4)+jd+(jm<7?(jm-1)*31:(jm-7)*30+186);let gy=400*Math.floor(days/146097);days%=146097;if(days>36524){gy+=100*Math.floor(--days/36524);days%=36524;if(days>=365)days++}gy+=4*Math.floor(days/1461);days%=1461;if(days>365){gy+=Math.floor((days-1)/365);days=(days-1)%365}let gd=days+1;const sa=[0,31,(gy%4===0&&gy%100!==0)||gy%400===0?29:28,31,30,31,30,31,31,30,31,30,31];let gm;for(gm=0;gm<13&&gd>sa[gm];gm++)gd-=sa[gm];return[gy,gm,gd]}
const MONTHS=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const jOf=dt=>{const[a,b,c]=g2j(dt.getFullYear(),dt.getMonth()+1,dt.getDate());return `${a}/${pad(b)}/${pad(c)}`};
const jToday=()=>jOf(new Date());
function parseJ(s){const m=toEn(s).trim().replace(/[-.]/g,'/').match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);if(!m)return null;const y=+m[1],mo=+m[2],d=+m[3];if(y<1300||y>1500||mo<1||mo>12||d<1||d>(mo<=6?31:30))return null;return `${y}/${pad(mo)}/${pad(d)}`}
const monthKey=s=>String(s||'').slice(0,7);
const monthLabel=k=>{const[y,m]=k.split('/');return MONTHS[+m-1]+' '+toFa(y)};
function shiftMonth(k,delta){let[y,m]=k.split('/').map(Number);m+=delta;while(m<1){m+=12;y--}while(m>12){m-=12;y++}return `${y}/${pad(m)}`}
const gOfJ=s=>{const[y,m,d]=s.split('/').map(Number);const[gy,gm,gd]=j2g(y,m,d);return new Date(gy,gm-1,gd)};
const weekdayOfJ=s=>gOfJ(s).getDay();
const shiftDay=(s,n)=>{const d=gOfJ(s);d.setDate(d.getDate()+n);return jOf(d)};
const fmtJLong=s=>{try{return new Intl.DateTimeFormat('fa-IR-u-ca-persian',{weekday:'long',day:'numeric',month:'long'}).format(gOfJ(s))}catch(e){return toFa(s)}};

/* ---------- domain ---------- */
const DAYS=[{d:6,n:'شنبه'},{d:0,n:'یکشنبه'},{d:1,n:'دوشنبه'},{d:2,n:'سه‌شنبه'},{d:3,n:'چهارشنبه'},{d:4,n:'پنجشنبه'}];
const DAYNAME={6:'شنبه',0:'یکشنبه',1:'دوشنبه',2:'سه‌شنبه',3:'چهارشنبه',4:'پنجشنبه',5:'جمعه'};
const DAYORDER=[6,0,1,2,3,4,5];
const ODD=[6,1,3],EVEN=[0,2,4];
const MODES={
  rent:{t:'اجاره سانس',d:'فقط ساعت سانس مهم است، نه تعداد افراد. مبلغ ثابت برای هر دوره.'},
  student:{t:'ورودی به‌ازای شاگرد',d:'هر شاگرد بسته جلسه دارد، مثلاً ۱۲ جلسه = ۴ میلیون.'},
  custom:{t:'سفارشی',d:'قرارداد با عنوان و قاعده دلخواه خودتان.'}
};
const COLORS=['#6c63ff','#e0912f','#2a9d8f','#d9547a','#3a86c8','#8a6bd1','#c46a2f','#4a9e4f','#b0539b','#3f8f8a'];
const EXP_CATS=['اجاره ملک','قبوض (آب، برق، گاز)','حقوق و دستمزد','تعمیرات','تجهیزات','نظافت و بهداشت','تبلیغات','مالیات و عوارض','سایر'];
const ATT={present:'حاضر',absent:'غایب',excused:'غیبت موجه'};
const tracksStudents=c=>c.mode==='student'||(c.mode==='custom'&&c.trackBy==='student');
const modeName=c=>c.mode==='custom'?(c.customLabel||'سفارشی'):(MODES[c.mode]||MODES.rent).t;
const rem=o=>(+o.total||0)-(+o.used||0);
function status(o){const r=rem(o);if(o.active===false)return{k:'off',t:'غیرفعال'};if(r<0)return{k:'done',t:`${n2(-r)} جلسه بدهکار`};if(r===0)return{k:'done',t:'جلسات تمام شد'};if(r===1)return{k:'last',t:'جلسه آخر'};return{k:'ok',t:`${n2(r)} جلسه مانده`}}
const needsAlert=o=>o.active!==false&&rem(o)<=1;
const sortSlots=a=>[...(a||[])].sort((x,y)=>DAYORDER.indexOf(+x.day)-DAYORDER.indexOf(+y.day)||(x.start||'').localeCompare(y.start||''));
const tRange=s=>toFa((s.start||'')+(s.end?'–'+s.end:''));
function scheduleText(c){const sl=sortSlots(c.slots);if(!sl.length)return 'زمان ثابت ندارد';
  const same=sl.every(s=>s.start===sl[0].start&&s.end===sl[0].end);const ds=sl.map(s=>+s.day).sort().join();
  if(same){const t=tRange(sl[0]);if(ds===[...ODD].sort().join())return 'روزهای فرد · '+t;if(ds===[...EVEN].sort().join())return 'روزهای زوج · '+t;return sl.map(s=>DAYNAME[s.day]).join('، ')+' · '+t}
  return sl.map(s=>DAYNAME[s.day]+' '+tRange(s)).join('، ')}
const dedFor=s=>s==='present'?1:s==='absent'?(settings.absentDeducts?1:0):0;

/* ---------- storage (IndexedDB on this device) ---------- */
const COLS=['coaches','students','payments','expenses','attendance'];
const S={coaches:{},students:{},payments:{},expenses:{},attendance:{}};
let settings={absentDeducts:true,autoLockMin:5};
let idb=null,persisted=null;
const LS='gymmoon-fallback-v2';
function reqP(r){return new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function idbOpen(){return new Promise((res,rej)=>{if(!('indexedDB' in window))return rej(new Error('no idb'));const r=indexedDB.open('gymmoon',1);r.onupgradeneeded=()=>{const d=r.result;[...COLS,'meta'].forEach(n=>{if(!d.objectStoreNames.contains(n))d.createObjectStore(n)})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error('blocked'))})}
async function loadAll(){
  for(const c of COLS){const st=idb.transaction(c).objectStore(c);const[keys,vals]=await Promise.all([reqP(st.getAllKeys()),reqP(st.getAll())]);S[c]={};keys.forEach((k,i)=>{S[c][k]=vals[i]})}
  const m=await reqP(idb.transaction('meta').objectStore('meta').get('settings'));if(m)settings={...settings,...m};
}
function saveLS(){try{localStorage.setItem(LS,JSON.stringify({S,settings}))}catch(e){toast('ذخیره انجام نشد؛ حافظه مرورگر در دسترس نیست.')}}
function loadLS(){try{const d=JSON.parse(localStorage.getItem(LS)||'null');if(d){COLS.forEach(c=>S[c]=(d.S&&d.S[c])||{});settings={...settings,...(d.settings||{})}}}catch(e){}}
function txWrite(stores,fn){
  if(!idb){saveLS();return Promise.resolve()}
  return new Promise((res,rej)=>{let tx;try{tx=idb.transaction(stores,'readwrite')}catch(e){return rej(e)}fn(tx);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)})
    .catch(e=>{toast('ذخیره روی دستگاه انجام نشد'+(e&&e.name==='QuotaExceededError'?'؛ حافظه گوشی پر است.':'. دوباره امتحان کنید.'))});
}
const clone=o=>JSON.parse(JSON.stringify(o));
function put(col,id,data){S[col][id]=data;scheduleRender();return txWrite([col],tx=>tx.objectStore(col).put(data,id))}
function del(col,id){delete S[col][id];scheduleRender();return txWrite([col],tx=>tx.objectStore(col).delete(id))}
function putMany(list){list=list.filter(Boolean);if(!list.length)return Promise.resolve();list.forEach(x=>{if(x.del)delete S[x.col][x.id];else S[x.col][x.id]=x.data});scheduleRender();
  const stores=[...new Set(list.map(x=>x.col))];return txWrite(stores,tx=>list.forEach(x=>{const st=tx.objectStore(x.col);if(x.del)st.delete(x.id);else st.put(x.data,x.id)}))}
function replaceAll(n){COLS.forEach(c=>S[c]=n[c]||{});scheduleRender();return txWrite(COLS,tx=>COLS.forEach(c=>{const st=tx.objectStore(c);st.clear();Object.entries(S[c]).forEach(([k,v])=>st.put(v,k))}))}
function saveSettings(){if(!idb){saveLS();return Promise.resolve()}return txWrite(['meta'],tx=>tx.objectStore('meta').put(settings,'settings'))}
const totalDocs=()=>COLS.reduce((s,c)=>s+Object.keys(S[c]).length,0);

/* migrate older records (days + start/end → slots) */
function migrate(){const w=[];Object.entries(S.coaches).forEach(([id,c])=>{if(!Array.isArray(c.slots)){const d={...c,slots:(c.days||[]).map(day=>({day:+day,start:c.start||'',end:c.end||''}))};delete d.days;delete d.start;delete d.end;w.push({col:'coaches',id,data:d})}});if(w.length)putMany(w)}

/* ---------- derived ---------- */
const coachList=()=>Object.entries(S.coaches).map(([id,c])=>({id,...c})).sort((a,b)=>(a.active===false)-(b.active===false)||(a.name||'').localeCompare(b.name||'','fa'));
const studentsOf=cid=>Object.entries(S.students).filter(([,s])=>s.coachId===cid).map(([id,s])=>({id,...s})).sort((a,b)=>(a.active===false)-(b.active===false)||(a.name||'').localeCompare(b.name||'','fa'));
const paymentsIn=k=>Object.entries(S.payments).filter(([,p])=>monthKey(p.date)===k).map(([id,p])=>({id,...p}));
const expensesIn=k=>Object.entries(S.expenses).filter(([,p])=>monthKey(p.date)===k).map(([id,p])=>({id,...p}));
const sum=(a,f=x=>x.amount)=>a.reduce((s,x)=>s+(+f(x)||0),0);
function alertsFor(c){if(c.active===false)return[];
  if(tracksStudents(c))return studentsOf(c.id).filter(needsAlert).map(s=>({who:s.name,id:s.id,type:'student',o:s}));
  return needsAlert(c)?[{who:'سانس / بسته خود مربی',id:c.id,type:'coach',o:c}]:[]}
function coachMessage(c){const items=alertsFor(c);
  let t=`سلام ${c.name} عزیز\nاز طرف باشگاه جیم مون (باشگاه ماه):\n\n`;
  if(!items.length)return t+'همه جلسات شما و شاگردانتان در وضعیت عادی است.\nبا تشکر';
  items.forEach(it=>{const r=rem(it.o);const line=r<=0?(r<0?`جلسات تمام شده و ${n2(-r)} جلسه بیشتر استفاده شده`:'جلسات تمام شده است'):'فقط یک جلسه مانده (جلسه آخر)';t+=`• ${it.type==='coach'?'سانس شما ('+modeName(c)+')':it.who}: ${line}\n`});
  return t+'\nلطفاً برای تمدید و واریز اقدام بفرمایید.\nبا تشکر، مدیریت جیم مون'}
const hasSample=()=>COLS.some(col=>Object.values(S[col]).some(x=>x&&x.sample));
const attId=(date,cid,start)=>date.replace(/\//g,'')+'_'+cid+'_'+String(start||'0000').replace(':','');
function sessionsOn(date){const wd=weekdayOfJ(date);const list=[];
  coachList().filter(c=>c.active!==false).forEach(c=>sortSlots(c.slots).filter(s=>+s.day===wd).forEach(s=>list.push({c,start:s.start,end:s.end,id:attId(date,c.id,s.start),planned:true})));
  Object.entries(S.attendance).filter(([,a])=>a.date===date).forEach(([id,a])=>{if(!list.some(x=>x.id===id)&&S.coaches[a.coachId])list.push({c:{id:a.coachId,...S.coaches[a.coachId]},start:a.start,end:a.end,id,planned:false})});
  return list.sort((a,b)=>(a.start||'').localeCompare(b.start||''))}
function attSummary(a){const r=Object.values((a&&a.records)||{});return{p:r.filter(x=>x.s==='present').length,ab:r.filter(x=>x.s==='absent').length,ex:r.filter(x=>x.s==='excused').length}}

/* ---------- render ---------- */
let view='dashboard',finMonth=monthKey(jToday()),attDate=jToday(),renderQ=false,unlocked=false;
function scheduleRender(){if(renderQ||!unlocked)return;renderQ=true;requestAnimationFrame(()=>{renderQ=false;render()})}
const moonSvg=()=>`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M40 8a25 25 0 1 0 16 38A21 21 0 1 1 40 8z" fill="var(--moon)"/></svg>`;
function render(){
  if(!unlocked)return;
  $$('#tabs a').forEach(a=>a.classList.toggle('on',a.dataset.v===view));
  let top='';
  if(updateReady)top+=`<div class="banner info"><span>نسخه جدید برنامه آماده است.</span><button class="btn sm primary" data-act="applyUpdate">به‌روزرسانی</button></div>`;
  if(hasSample())top+=`<div class="banner"><span>اطلاعات نمونه نمایش داده می‌شود. هر وقت آماده بودید پاکشان کنید.</span><button class="btn sm danger" data-act="clearSample">حذف داده‌های نمونه</button></div>`;
  else if(totalDocs()>0&&view==='dashboard'&&(!settings.lastBackup||Date.now()-settings.lastBackup>7*864e5))top+=`<div class="banner"><span>${settings.lastBackup?'بیش از یک هفته از آخرین پشتیبان گذشته است.':'هنوز از اطلاعات پشتیبان نگرفته‌اید.'} اطلاعات فقط روی همین دستگاه است.</span><button class="btn sm" data-act="exportBackup">دریافت پشتیبان اکسل</button></div>`;
  $('#view').innerHTML=top+({dashboard:vDashboard,attendance:vAttendance,coaches:vCoaches,schedule:vSchedule,finance:vFinance,settings:vSettings}[view])();
  if(modal&&modal.live)modal.live();
}
function remBlock(o,label){const st=status(o);const pct=o.total>0?Math.min(100,Math.max(0,(o.used/o.total)*100)):100;
  return `<div class="spread"><span class="label">${esc(label||'جلسات')}: ${n2(o.used||0)} از ${n2(o.total||0)}</span><span class="pill ${st.k}">${st.t}</span></div><div class="meter ${st.k}"><i style="width:${pct}%"></i></div>`}

function vDashboard(){
  const k=monthKey(jToday());const inc=sum(paymentsIn(k)),exp=sum(expensesIn(k)),pr=inc-exp;
  const coaches=coachList().filter(c=>c.active!==false);
  const alertCoaches=coaches.map(c=>({c,items:alertsFor(c)})).filter(x=>x.items.length);
  const today=jToday();const wd=new Date().getDay();const sess=sessionsOn(today);
  const activeSt=Object.values(S.students).filter(s=>s.active!==false&&S.coaches[s.coachId]).length;
  if(!coaches.length&&!Object.keys(S.payments).length)return `<div class="empty">${moonSvg()}<h2 style="color:var(--ink)">به جیم مون خوش آمدید</h2><div>مربی‌ها و شاگردان را یکی‌یکی اضافه کنید یا یکجا از فایل اکسل بخوانید.</div><div class="row" style="justify-content:center"><button class="btn primary" data-act="importExcel">ورود از اکسل</button><button class="btn" data-act="newCoach">افزودن مربی</button><button class="btn ghost" data-act="loadSample">دیدن نمونه</button></div></div>`;
  return `
  <div class="section"><div class="spread"><h2>وضعیت ${monthLabel(k)}</h2><a class="btn sm ghost" href="#finance">جزئیات مالی</a></div>
  <div class="kpis">
    <div class="kpi"><div class="label">درآمد این ماه</div><div class="v num">${n2(inc)} <small>تومان</small></div></div>
    <div class="kpi"><div class="label">مخارج این ماه</div><div class="v num">${n2(exp)} <small>تومان</small></div></div>
    <div class="kpi ${pr>=0?'profit':'loss'}"><div class="label">${pr>=0?'سود':'زیان'} این ماه</div><div class="v num">${n2(Math.abs(pr))} <small>تومان</small></div></div>
    <div class="kpi"><div class="label">مربی / شاگرد فعال</div><div class="v num">${n2(coaches.length)} <small>مربی</small> · ${n2(activeSt)} <small>شاگرد</small></div></div>
  </div></div>
  <div class="section"><div class="spread"><h2>کلاس‌های امروز · ${DAYNAME[wd]}</h2><a class="btn sm ghost" href="#attendance">حضور و غیاب</a></div>
  ${wd===5&&!sess.length?`<div class="friday">جمعه‌ها باشگاه تعطیل است.</div>`:sess.length?`<div class="grid">${sess.map(sessCard).join('')}</div>`:`<div class="empty" style="padding:18px">امروز کلاسی در برنامه نیست.</div>`}</div>
  <div class="section"><div class="spread"><h2>نیاز به تمدید</h2><span class="muted" style="font-size:13px">جلسه آخر یا تمام‌شده، به تفکیک مربی</span></div>
  ${alertCoaches.length?`<div class="grid">${alertCoaches.map(({c,items})=>{const bad=items.some(i=>rem(i.o)<=0);return `<div class="card alert-card ${bad?'bad':''}">
    <div class="head"><div class="name"><i class="dot" style="background:${esc(c.color)}"></i><span>${esc(c.name)}</span></div><span class="chip">${esc(modeName(c))}</span></div>
    <ul class="alert-list">${items.map(i=>{const st=status(i.o);return `<li><span>${esc(i.who)}</span><span class="pill ${st.k}">${st.t}</span></li>`}).join('')}</ul>
    <div class="row"><button class="btn sm" data-act="msg" data-id="${c.id}">پیام برای مربی</button><button class="btn sm ghost" data-act="openCoach" data-id="${c.id}">شارژ و جزئیات</button></div></div>`}).join('')}</div>`
  :`<div class="empty" style="padding:18px">همه بسته‌ها و سانس‌ها جلسه کافی دارند.</div>`}</div>`;
}
function sessCard(x){const a=S.attendance[x.id];const c=x.c;let st;
  if(!a)st='<span class="pill off">ثبت نشده</span>';
  else if(tracksStudents(c)){const s=attSummary(a);st=`<span class="pill ok">${n2(s.p)} حاضر</span>${s.ab?` <span class="pill done">${n2(s.ab)} غایب</span>`:''}${s.ex?` <span class="pill last">${n2(s.ex)} موجه</span>`:''}`}
  else st=a.held?'<span class="pill ok">برگزار شد</span>':'<span class="pill off">برگزار نشد</span>';
  return `<button class="sess" style="--c:${esc(c.color)}" data-act="att" data-cid="${c.id}" data-date="${x.id.slice(0,8)}" data-start="${esc(x.start||'')}" data-end="${esc(x.end||'')}" data-aid="${x.id}">
    <span class="t num">${toFa(x.start||'—')}</span><span style="min-width:0"><b>${esc(c.name)}</b><br><span class="label">${esc(modeName(c))}${x.end?' · تا '+toFa(x.end):''}${x.planned?'':' · خارج از برنامه'}</span></span><span class="row" style="gap:4px;justify-content:flex-end">${st}</span></button>`}

/* attendance view */
function vAttendance(){
  const d=attDate;const sess=sessionsOn(d);const wd=weekdayOfJ(d);const mk=monthKey(d);
  const month=Object.values(S.attendance).filter(a=>monthKey(a.date)===mk);
  const byC={};month.forEach(a=>{const r=byC[a.coachId]=byC[a.coachId]||{n:0,p:0,ab:0,ex:0};r.n++;const s=attSummary(a);r.p+=s.p;r.ab+=s.ab;r.ex+=s.ex});
  return `<div class="section"><div class="spread">
    <div class="row"><button class="icon" data-act="dPrev" aria-label="روز قبل">›</button><div style="text-align:center;min-width:150px"><h2>${esc(fmtJLong(d))}</h2><span class="label num">${toFa(d)}</span></div><button class="icon" data-act="dNext" aria-label="روز بعد">‹</button>${d!==jToday()?'<button class="btn sm" data-act="dToday">امروز</button>':''}</div>
    <button class="btn" data-act="extraSession">+ جلسه خارج از برنامه</button></div>
    ${sess.length?`<div class="grid">${sess.map(x=>sessCard({...x,id:x.id})).join('')}</div>`:`<div class="empty" style="padding:18px">${wd===5?'جمعه تعطیل است.':'در برنامه این روز کلاسی نیست.'} اگر جلسه‌ای جابه‌جا شده، از «جلسه خارج از برنامه» ثبتش کنید.</div>`}
    <div class="label">با زدن روی هر کلاس، حاضر و غایب‌ها را علامت بزنید. حاضر${settings.absentDeducts?' و غایبِ بدون عذر':''} یک جلسه از بسته شاگرد کم می‌کند. این قاعده در تنظیمات قابل تغییر است.</div></div>
  <div class="section"><h3>خلاصه حضور ${monthLabel(mk)}</h3>
  ${Object.keys(byC).length?`<div class="tbl-wrap"><table><thead><tr><th>مربی</th><th>جلسات ثبت‌شده</th><th>حاضر</th><th>غایب</th><th>موجه</th></tr></thead><tbody>${Object.entries(byC).map(([cid,r])=>{const c=S.coaches[cid];return `<tr><td>${c?`<span class="row" style="gap:6px"><i class="dot" style="background:${esc(c.color)}"></i>${esc(c.name)}</span>`:'مربی حذف‌شده'}</td><td class="num">${n2(r.n)}</td><td class="num">${n2(r.p)}</td><td class="num">${n2(r.ab)}</td><td class="num">${n2(r.ex)}</td></tr>`}).join('')}</tbody></table></div>`:`<div class="empty" style="padding:18px">در این ماه هنوز حضور و غیابی ثبت نشده است.</div>`}</div>`;
}

function vCoaches(){const list=coachList();
  return `<div class="section"><div class="spread"><h2>مربی‌ها</h2><div class="row"><button class="btn" data-act="importExcel">ورود از اکسل</button><button class="btn primary" data-act="newCoach">+ مربی جدید</button></div></div>
  ${list.length?`<div class="grid">${list.map(coachCard).join('')}</div>`:`<div class="empty">${moonSvg()}<div>هنوز مربی‌ای ثبت نشده. برای هر مربی نوع قرارداد و روز و ساعت کلاس‌ها را مشخص کنید.</div><div class="row" style="justify-content:center"><button class="btn primary" data-act="newCoach">افزودن مربی</button><button class="btn" data-act="importExcel">ورود از اکسل</button></div></div>`}</div>`}
function coachCard(c){const k=monthKey(jToday());const paid=sum(paymentsIn(k).filter(p=>p.coachId===c.id));let body;
  if(tracksStudents(c)){const st=studentsOf(c.id).filter(s=>s.active!==false);const al=st.filter(needsAlert).length;body=`<div class="spread"><span class="label">${n2(st.length)} شاگرد فعال</span>${al?`<span class="pill last">${n2(al)} نیاز به تمدید</span>`:`<span class="pill ok">همه فعال</span>`}</div>`}
  else body=remBlock(c,'جلسات این دوره');
  return `<button class="card click" data-act="openCoach" data-id="${c.id}">
    <div class="head"><div class="name"><i class="dot" style="background:${esc(c.color)}"></i><span>${esc(c.name)}</span></div><span class="chip">${esc(modeName(c))}</span></div>
    <div class="muted" style="font-size:13px">${esc(scheduleText(c))}</div>${body}
    <div class="label">پرداختی ${monthLabel(k)}: <b class="num" style="color:var(--ink)">${money(paid)}</b>${c.active===false?' · غیرفعال':''}</div></button>`}

function vSchedule(){const cs=coachList().filter(c=>c.active!==false);const wd=new Date().getDay();
  return `<div class="section"><div class="spread"><h2>برنامه هفتگی سالن</h2><span class="muted" style="font-size:13px">شنبه تا پنجشنبه · جمعه تعطیل</span></div>
  <div class="week">${DAYS.map(d=>{const sl=[];cs.forEach(c=>sortSlots(c.slots).filter(s=>+s.day===d.d).forEach(s=>sl.push({c,s})));sl.sort((a,b)=>(a.s.start||'').localeCompare(b.s.start||''));
    return `<div class="day ${d.d===wd?'today':''}"><h4><span>${d.n}</span>${d.d===wd?'<span class="chip">امروز</span>':''}</h4>${sl.length?sl.map(({c,s})=>{const shared=sl.filter(o=>o.c.id!==c.id&&o.s.start&&s.start&&o.s.start<(s.end||s.start)&&s.start<(o.s.end||o.s.start)).map(o=>o.c.name);
      return `<button class="slot" style="--c:${esc(c.color)}" data-act="openCoach" data-id="${c.id}"><b>${esc(c.name)}</b><span class="num">${tRange(s)||'بدون ساعت'}</span><span class="muted">${esc(modeName(c))}</span>${shared.length?`<span class="chip">هم‌زمان با ${esc(shared.join('، '))}</span>`:''}</button>`}).join(''):'<span class="muted" style="font-size:13px">خالی</span>'}</div>`}).join('')}</div>
  <div class="friday">جمعه · تعطیل</div>${clashes(cs)}</div>`}
function clashes(cs){const out=[];DAYS.forEach(d=>{const sl=[];cs.forEach(c=>(c.slots||[]).filter(s=>+s.day===d.d&&s.start&&s.end).forEach(s=>sl.push({c,s})));
  for(let i=0;i<sl.length;i++)for(let j=i+1;j<sl.length;j++){const a=sl[i],b=sl[j];if(a.c.id===b.c.id)continue;if((a.c.mode==='rent'||b.c.mode==='rent')&&a.s.start<b.s.end&&b.s.start<a.s.end)out.push(`${d.n}: ${esc(a.c.name)} و ${esc(b.c.name)}`)}});
  return out.length?`<div class="banner"><span>سانس اجاره‌ای با کلاس دیگری هم‌زمان است: ${out.join(' · ')}</span></div>`:''}

function vFinance(){
  const k=finMonth;const pays=paymentsIn(k),exps=expensesIn(k);const inc=sum(pays),exp=sum(exps),pr=inc-exp;
  const byCoach={};pays.forEach(p=>{const key=p.coachId&&S.coaches[p.coachId]?p.coachId:'_';const r=byCoach[key]=byCoach[key]||{amt:0,n:0,st:new Set()};r.amt+=+p.amount||0;r.n++;if(p.studentId)r.st.add(p.studentId)});
  const rows=Object.entries(byCoach).sort((a,b)=>b[1].amt-a[1].amt);const maxC=Math.max(1,...rows.map(r=>r[1].amt));
  const byCat={};exps.forEach(e=>{const c=e.category||'سایر';byCat[c]=(byCat[c]||0)+(+e.amount||0)});
  const cats=Object.entries(byCat).sort((a,b)=>b[1]-a[1]);const maxE=Math.max(1,...cats.map(c=>c[1]));
  const tr=[-5,-4,-3,-2,-1,0].map(d=>shiftMonth(k,d)).map(m=>({m,i:sum(paymentsIn(m)),e:sum(expensesIn(m))}));const maxT=Math.max(1,...tr.flatMap(t=>[t.i,t.e]));
  const tx=[...pays.map(p=>({...p,kind:'in'})),...exps.map(e=>({...e,kind:'out'}))].sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||0)-(a.createdAt||0));
  const prevRec=expensesIn(shiftMonth(k,-1)).filter(e=>e.recurring).length;
  return `<div class="section"><div class="spread">
    <div class="row"><button class="icon" data-act="mPrev" aria-label="ماه قبل">›</button><h2 style="min-width:120px;text-align:center">${monthLabel(k)}</h2><button class="icon" data-act="mNext" aria-label="ماه بعد">‹</button></div>
    <div class="row"><button class="btn" data-act="newIncome">+ درآمد</button><button class="btn primary" data-act="newExpense">+ هزینه</button></div></div>
  <div class="kpis">
    <div class="kpi"><div class="label">درآمد</div><div class="v num">${n2(inc)} <small>تومان</small></div><div class="label">${n2(pays.length)} پرداخت</div></div>
    <div class="kpi"><div class="label">مخارج</div><div class="v num">${n2(exp)} <small>تومان</small></div><div class="label">${n2(exps.length)} قلم هزینه</div></div>
    <div class="kpi ${pr>=0?'profit':'loss'}"><div class="label">${pr>=0?'سود خالص':'زیان'}</div><div class="v num">${n2(Math.abs(pr))} <small>تومان</small></div><div class="label">${inc?'حاشیه سود '+n2(Math.round(pr/inc*100))+'٪':'—'}</div></div>
  </div></div>
  <div class="section"><div class="spread"><h3>روند شش ماه</h3><div class="legend"><span><i style="background:var(--accent)"></i>درآمد</span><span><i style="background:var(--moon)"></i>مخارج</span></div></div>
  <div class="trend">${tr.map(t=>`<div class="col ${t.m===k?'cur':''}" title="${esc(monthLabel(t.m))}: درآمد ${esc(money(t.i))}، مخارج ${esc(money(t.e))}"><div class="bars"><i class="inc" style="height:${t.i/maxT*100}%"></i><i class="exp" style="height:${t.e/maxT*100}%"></i></div><span>${MONTHS[+t.m.slice(5)-1]}</span></div>`).join('')}</div></div>
  <div class="section"><h3>سهم هر مربی در ${monthLabel(k)}</h3>
  ${rows.length?`<div class="tbl-wrap"><table><thead><tr><th>مربی</th><th>نوع قرارداد</th><th>تعداد پرداخت</th><th>شاگردان پرداخت‌کننده</th><th>مبلغ</th><th style="width:28%"></th></tr></thead><tbody>${rows.map(([cid,r])=>{const c=S.coaches[cid];return `<tr><td>${c?`<span class="row" style="gap:6px"><i class="dot" style="background:${esc(c.color)}"></i>${esc(c.name)}</span>`:'سایر درآمدها'}</td><td>${c?esc(modeName(c)):'—'}</td><td class="num">${n2(r.n)}</td><td class="num">${r.st.size?n2(r.st.size):'—'}</td><td class="num"><b>${money(r.amt)}</b></td><td><div class="bar" style="width:${r.amt/maxC*100}%"></div></td></tr>`}).join('')}</tbody></table></div>`:`<div class="empty" style="padding:18px">در این ماه پرداختی ثبت نشده است. پرداخت‌ها با «شارژ» هر مربی یا شاگرد ثبت می‌شوند.</div>`}</div>
  <div class="section"><div class="spread"><h3>مخارج بر اساس دسته</h3>${prevRec?`<button class="btn sm" data-act="copyRecurring">کپی ${n2(prevRec)} هزینه ثابت از ماه قبل</button>`:''}</div>
  ${cats.length?`<div class="tbl-wrap"><table><tbody>${cats.map(([c,a])=>`<tr><td>${esc(c)}</td><td class="num"><b>${money(a)}</b></td><td style="width:45%"><div class="bar" style="width:${a/maxE*100}%;background:var(--accent)"></div></td></tr>`).join('')}</tbody></table></div>`:`<div class="empty" style="padding:18px">هزینه‌ای برای این ماه ثبت نشده است.</div>`}</div>
  <div class="section"><h3>همه تراکنش‌های ماه</h3>
  ${tx.length?`<div class="tbl-wrap"><table><thead><tr><th>تاریخ</th><th>نوع</th><th>شرح</th><th>مبلغ</th><th></th></tr></thead><tbody>${tx.map(t=>{let d;if(t.kind==='in'){const c=S.coaches[t.coachId],s=S.students[t.studentId];d=[c&&c.name,s&&s.name,t.note].filter(Boolean).map(esc).join(' · ')+(t.sessionsAdded?` <span class="chip">${n2(t.sessionsAdded)} جلسه</span>`:'')}else d=[t.category,t.note].filter(Boolean).map(esc).join(' · ')+(t.recurring?' <span class="chip">ثابت ماهانه</span>':'');
    return `<tr><td class="num">${toFa(t.date)}</td><td>${t.kind==='in'?'<span class="pill ok">درآمد</span>':'<span class="pill done">هزینه</span>'}</td><td class="wrap-text">${d||'—'}</td><td class="num"><b>${money(t.amount)}</b></td><td><button class="btn sm danger" data-act="delTx" data-col="${t.kind==='in'?'payments':'expenses'}" data-id="${t.id}">حذف</button></td></tr>`}).join('')}</tbody></table></div>`:`<div class="empty" style="padding:18px">تراکنشی ثبت نشده است.</div>`}</div>`;
}

let installEvt=null,updateReady=false;
function vSettings(){
  const lb=settings.lastBackup?toFa(jOf(new Date(settings.lastBackup))):'هرگز';
  const standalone=window.matchMedia&&matchMedia('(display-mode: standalone)').matches||navigator.standalone;
  return `<div class="section"><h2>تنظیمات</h2><div class="set-list">
  <div class="set-item"><h3>اکسل</h3><div class="muted" style="font-size:14px">شاگردان هر مربی را از فایل اکسل بخوانید. هر برگه (Sheet) فایل به اسم یک مربی باشد، یا یک ستون «مربی» داشته باشد. برای شروع فایل نمونه را بگیرید.</div>
    <div class="row"><button class="btn primary" data-act="importExcel">ورود از اکسل</button><button class="btn" data-act="template">دریافت فایل نمونه</button><button class="btn" data-act="exportCoaches">خروجی شاگردان هر مربی</button></div></div>
  <div class="set-item"><h3>پشتیبان و انتقال به دستگاه دیگر</h3><div class="muted" style="font-size:14px">همه اطلاعات روی همین دستگاه ذخیره می‌شود. فایل پشتیبان اکسل همه چیز را دارد: مربی‌ها، شاگردان، حضور و غیاب، پرداخت‌ها و مخارج. برای انتقال به گوشی یا کامپیوتر دیگر، همین فایل را آنجا با «ورود از اکسل» باز کنید.</div>
    <div class="row"><button class="btn primary" data-act="exportBackup">دریافت پشتیبان کامل</button><button class="btn" data-act="importExcel">بازگردانی از پشتیبان</button></div>
    <div class="label">آخرین پشتیبان: <span class="num">${lb}</span> · ${n2(totalDocs())} رکورد ذخیره شده · ${persisted?'حافظه ماندگار فعال است':'حافظه ماندگار تأیید نشده؛ پشتیبان منظم بگیرید'}</div></div>
  <div class="set-item"><h3>قاعده کسر جلسه</h3><label class="check"><input type="checkbox" id="setAbsent" ${settings.absentDeducts?'checked':''}> غیبت بدون عذر هم یک جلسه از بسته شاگرد کم کند</label><div class="label">حاضر همیشه یک جلسه کم می‌کند و غیبت موجه هیچ وقت کم نمی‌کند. تغییر این قاعده جلسه‌های قبلاً ثبت‌شده را عوض نمی‌کند.</div></div>
  <div class="set-item"><h3>رمز ورود</h3><div class="row"><button class="btn" data-act="changePin">تغییر رمز</button><button class="btn" data-act="lockNow">قفل کردن الان</button>
    <label class="check">قفل خودکار بعد از <select id="setLock" style="border:1px solid var(--line);border-radius:8px;padding:2px 6px;background:var(--surface)">${[1,5,15,60,0].map(m=>`<option value="${m}" ${settings.autoLockMin===m?'selected':''}>${m?n2(m)+' دقیقه':'هیچ وقت'}</option>`).join('')}</select></label></div>
    <div class="label">رمز فقط جلوی باز شدن برنامه روی این دستگاه را می‌گیرد. اگر فراموشش کنید، باید اطلاعات را پاک کنید و از پشتیبان برگردانید.</div></div>
  <div class="set-item"><h3>نصب روی گوشی</h3>${standalone?'<div class="pill ok" style="justify-self:start">برنامه نصب شده است</div>':`${installEvt?'<button class="btn primary" data-act="install" style="justify-self:start">نصب برنامه</button>':''}
    <div class="muted" style="font-size:14px">اندروید (Chrome): منوی سه‌نقطه ← «نصب برنامه» یا «افزودن به صفحه اصلی».<br>آیفون (Safari): دکمه اشتراک‌گذاری ← «Add to Home Screen».<br>بعد از نصب، برنامه بدون اینترنت هم کار می‌کند.</div>`}</div>
  <div class="set-item"><h3>داده‌های نمونه</h3><div class="row">${hasSample()?'<button class="btn danger" data-act="clearSample">حذف داده‌های نمونه</button>':'<button class="btn" data-act="loadSample">بارگذاری داده نمونه</button>'}</div></div>
  <div class="set-item"><h3>پاک کردن همه اطلاعات</h3><div class="label">همه مربی‌ها، شاگردان، حضور و غیاب و حساب‌ها از این دستگاه پاک می‌شوند و برنمی‌گردند، مگر فایل پشتیبان داشته باشید.</div><button class="btn danger" data-act="wipeAll" style="justify-self:start">پاک کردن همه اطلاعات</button></div>
  <div class="label">جیم مون نسخه ${toFa(APP_VERSION)}</div>
  </div></div>`;
}

/* ---------- modal ---------- */
let modal=null;
function openModal(title,html,mount,live){$('#modalRoot').innerHTML=`<div class="overlay" data-act="closeOverlay"><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="mh"><h3>${esc(title)}</h3><button class="icon" data-act="closeModal" aria-label="بستن">✕</button></div><div class="mb" id="mb">${html}</div></div></div>`;
  modal={live:live||null};if(mount)mount($('#mb'))}
function closeModal(){$('#modalRoot').innerHTML='';modal=null}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal)closeModal()});
function moneyField(id,label,val){return `<div class="field"><label for="${id}">${label}</label><input id="${id}" inputmode="numeric" data-money value="${val?n2(val):''}" placeholder="مثلاً ۴٬۰۰۰٬۰۰۰"><span class="hint" data-for="${id}">${val?money(val):''}</span></div>`}
function dateField(id,label,val){return `<div class="field"><label for="${id}">${label}</label><input id="${id}" inputmode="numeric" value="${toFa(val||jToday())}" placeholder="۱۴۰۵/۰۹/۰۸"><span class="hint">تاریخ شمسی: سال/ماه/روز</span></div>`}
document.addEventListener('input',e=>{if(e.target.matches('[data-money]')){const v=parseNum(e.target.value);const h=$(`[data-for="${e.target.id}"]`);if(h)h.textContent=v?money(v):''}});
document.addEventListener('blur',e=>{if(e.target.matches&&e.target.matches('[data-money]')){const v=parseNum(e.target.value);if(v)e.target.value=n2(v)}},true);
document.addEventListener('change',e=>{
  if(e.target.id==='setAbsent'){settings.absentDeducts=e.target.checked;saveSettings();toast('ذخیره شد');render()}
  if(e.target.id==='setLock'){settings.autoLockMin=+e.target.value;saveSettings();toast('ذخیره شد')}
});

/* ---------- coach form (per-day slots) ---------- */
function slotRow(s){return `<div class="slot-row"><select aria-label="روز">${DAYS.map(d=>`<option value="${d.d}" ${+s.day===d.d?'selected':''}>${d.n}</option>`).join('')}</select><input type="time" aria-label="شروع" value="${esc(s.start||'')}"><input type="time" aria-label="پایان" value="${esc(s.end||'')}"><button type="button" class="icon" data-slot-del aria-label="حذف این زمان">✕</button></div>`}
function coachForm(id){
  const c=id?S.coaches[id]:{mode:'rent',slots:ODD.map(d=>({day:d,start:'17:00',end:'18:30'})),pkgSessions:12,pkgFee:0,trackBy:'coach',active:true};const isNew=!id;
  openModal(isNew?'مربی جدید':'ویرایش '+c.name,`<form class="f" id="cf">
    <div class="fg"><div class="field"><label for="cName">نام مربی</label><input id="cName" required value="${esc(c.name||'')}" placeholder="مثلاً روژن"></div>
    <div class="field"><label for="cPhone">شماره تماس</label><input id="cPhone" inputmode="tel" value="${esc(c.phone||'')}" placeholder="۰۹۱۲…"></div></div>
    <div class="field"><label>نوع قرارداد</label><div class="modes">${Object.entries(MODES).map(([k,m])=>`<label><input type="radio" name="mode" value="${k}" ${c.mode===k?'checked':''}><b>${m.t}</b><span>${m.d}</span></label>`).join('')}</div></div>
    <div class="fg" id="customBox"><div class="field"><label for="cLabel">عنوان قرارداد سفارشی</label><input id="cLabel" value="${esc(c.customLabel||'')}" placeholder="مثلاً کلاس خصوصی، تیم، اجاره ساعتی"></div>
    <div class="field"><label for="cTrack">جلسات را چطور بشمارم؟</label><select id="cTrack"><option value="coach" ${c.trackBy!=='student'?'selected':''}>کل مربی (یک بسته مشترک)</option><option value="student" ${c.trackBy==='student'?'selected':''}>هر شاگرد جداگانه</option></select></div></div>
    <div class="field"><label>روزها و ساعت‌های کلاس (هر روز می‌تواند ساعت جدا داشته باشد)</label>
      <div class="slots" id="slots">${sortSlots(c.slots).map(slotRow).join('')}</div>
      <div class="row"><button type="button" class="btn sm" data-slot-add>+ افزودن روز و ساعت</button><button type="button" class="btn sm ghost" data-preset="odd">روزهای فرد</button><button type="button" class="btn sm ghost" data-preset="even">روزهای زوج</button><button type="button" class="btn sm ghost" data-preset="clear">بدون زمان ثابت</button></div>
      <span class="hint">جلسه‌هایی که جابه‌جا می‌شوند را در حضور و غیاب با «جلسه خارج از برنامه» ثبت کنید.</span></div>
    <div class="fg"><div class="field"><label for="cSess" id="lSess">تعداد جلسات هر دوره</label><input id="cSess" inputmode="numeric" value="${toFa(c.pkgSessions||12)}"><span class="hint" id="hSess"></span></div>
    ${moneyField('cFee','مبلغ',c.pkgFee)}</div>
    <div class="fg" id="adjBox" ${isNew?'hidden':''}><div class="field"><label for="cTotal">جلسات کل این دوره</label><input id="cTotal" inputmode="numeric" value="${toFa(c.total||0)}"></div><div class="field"><label for="cUsed">جلسات استفاده‌شده</label><input id="cUsed" inputmode="numeric" value="${toFa(c.used||0)}"><span class="hint">برای اصلاح دستی شمارش</span></div></div>
    ${isNew?`<label class="check" id="initBox"><input type="checkbox" id="cInit" checked> همین الان دوره اول را شارژ کن و پرداخت را ثبت کن</label>`:`<label class="check"><input type="checkbox" id="cActive" ${c.active!==false?'checked':''}> مربی فعال است</label>`}
    <div class="field"><label for="cNotes">یادداشت</label><textarea id="cNotes" rows="2">${esc(c.notes||'')}</textarea></div>
    <div class="row"><button class="btn primary" type="submit">${isNew?'ثبت مربی':'ذخیره تغییرات'}</button><button class="btn ghost" type="button" data-act="${isNew?'closeModal':'openCoach'}" data-id="${id||''}">انصراف</button>${isNew?'':`<button class="btn danger" type="button" data-act="delCoach" data-id="${id}" style="margin-inline-start:auto">حذف مربی</button>`}</div>
  </form>`,mb=>{
    let touched=!isNew;
    const sync=()=>{const m=$('input[name=mode]:checked',mb).value;const ts=m==='student'||(m==='custom'&&$('#cTrack',mb).value==='student');
      $('#customBox',mb).hidden=m!=='custom';
      $('#lSess',mb).textContent=ts?'جلسات بسته هر شاگرد':'تعداد جلسات هر دوره';
      $('label[for=cFee]',mb).textContent=m==='rent'?'مبلغ اجاره هر دوره (تومان)':ts?'شهریه هر شاگرد برای هر بسته (تومان)':'مبلغ هر دوره (تومان)';
      $('#hSess',mb).textContent=ts?'پیش‌فرض برای شاگردان جدید؛ برای هر شاگرد قابل تغییر است.':'بعد از این تعداد جلسه برای تمدید هشدار می‌گیرید.';
      const ib=$('#initBox',mb);if(ib)ib.hidden=ts;if(!isNew)$('#adjBox',mb).hidden=ts;
      if(!touched){const n=$$('.slot-row',mb).length;if(n)$('#cSess',mb).value=toFa(n*4)}};
    mb.addEventListener('change',sync);$('#cSess',mb).addEventListener('input',()=>{touched=true});
    mb.addEventListener('click',e=>{
      if(e.target.closest('[data-slot-del]')){e.target.closest('.slot-row').remove();sync();return}
      if(e.target.closest('[data-slot-add]')){const rows=$$('.slot-row',mb);const last=rows[rows.length-1];const prev=last?{start:$$('input',last)[0].value,end:$$('input',last)[1].value}:{start:'17:00',end:'18:30'};const used=rows.map(r=>+$('select',r).value);const next=DAYS.find(d=>!used.includes(d.d))||DAYS[0];$('#slots',mb).insertAdjacentHTML('beforeend',slotRow({day:next.d,...prev}));sync();return}
      const p=e.target.dataset.preset;if(!p)return;const first=$('.slot-row',mb);const t=first?{start:$$('input',first)[0].value,end:$$('input',first)[1].value}:{start:'17:00',end:'18:30'};
      $('#slots',mb).innerHTML=p==='clear'?'':(p==='odd'?ODD:EVEN).map(d=>slotRow({day:d,...t})).join('');sync()});
    sync();
    $('#cf',mb).addEventListener('submit',e=>{e.preventDefault();
      const name=$('#cName',mb).value.trim();if(!name){$('#cName',mb).focus();return}
      const mode=$('input[name=mode]:checked',mb).value;
      const slots=$$('.slot-row',mb).map(r=>({day:+$('select',r).value,start:$$('input',r)[0].value,end:$$('input',r)[1].value}));
      const bad=slots.find(s=>s.start&&s.end&&s.end<=s.start);if(bad){toast(`ساعت پایان ${DAYNAME[bad.day]} باید بعد از شروع باشد`);return}
      const d={...(id?clone(S.coaches[id]):{}),name,phone:toEn($('#cPhone',mb).value.trim()),mode,customLabel:$('#cLabel',mb).value.trim(),trackBy:mode==='custom'?$('#cTrack',mb).value:(mode==='student'?'student':'coach'),
        slots:sortSlots(slots),pkgSessions:parseNum($('#cSess',mb).value)||12,pkgFee:parseNum($('#cFee',mb).value),notes:$('#cNotes',mb).value.trim()};
      if(isNew){Object.assign(d,{createdAt:Date.now(),active:true,color:COLORS[Object.keys(S.coaches).length%COLORS.length],used:0});
        const init=$('#cInit',mb).checked&&!tracksStudents(d);d.total=init?d.pkgSessions:0;if(init)d.lastCharge=jToday();
        const nid=uid();const w=[{col:'coaches',id:nid,data:d}];
        if(init&&d.pkgFee)w.push({col:'payments',id:uid(),data:{date:jToday(),amount:d.pkgFee,coachId:nid,studentId:null,sessionsAdded:d.pkgSessions,note:'شارژ دوره اول',createdAt:Date.now()}});
        putMany(w);toast('مربی ثبت شد');if(tracksStudents(d))openCoach(nid);else closeModal();
      }else{d.active=$('#cActive',mb).checked;if(!tracksStudents(d)){d.total=parseNum($('#cTotal',mb).value);d.used=parseNum($('#cUsed',mb).value)}put('coaches',id,d);toast('ذخیره شد');openCoach(id)}
    });
  });
}

/* ---------- student form ---------- */
function studentForm(cid,sid){
  const c=S.coaches[cid];const s=sid?S.students[sid]:{sessions:c.pkgSessions||12,fee:c.pkgFee||0,active:true};const isNew=!sid;
  openModal(isNew?`شاگرد جدید برای ${c.name}`:'ویرایش '+s.name,`<form class="f" id="sf">
    <div class="fg"><div class="field"><label for="sName">نام شاگرد</label><input id="sName" required value="${esc(s.name||'')}"></div>
    <div class="field"><label for="sPhone">شماره تماس</label><input id="sPhone" inputmode="tel" value="${esc(s.phone||'')}"></div></div>
    <div class="fg"><div class="field"><label for="sSess">جلسات هر بسته</label><input id="sSess" inputmode="numeric" value="${toFa(s.sessions||12)}"></div>${moneyField('sFee','مبلغ هر بسته (سهم باشگاه)',s.fee)}</div>
    ${isNew?`<label class="check"><input type="checkbox" id="sInit" checked> بسته اول پرداخت شده؛ شارژ کن و در درآمد ثبت کن</label>${dateField('sDate','تاریخ پرداخت')}`
    :`<div class="fg"><div class="field"><label for="sTotal">جلسات کل دوره فعلی</label><input id="sTotal" inputmode="numeric" value="${toFa(s.total||0)}"></div><div class="field"><label for="sUsed">جلسات استفاده‌شده</label><input id="sUsed" inputmode="numeric" value="${toFa(s.used||0)}"><span class="hint">برای اصلاح دستی شمارش</span></div></div>
      <div class="field"><label for="sCoach">مربی</label><select id="sCoach">${coachList().filter(x=>tracksStudents(x)).map(x=>`<option value="${x.id}" ${x.id===cid?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div>
      <label class="check"><input type="checkbox" id="sActive" ${s.active!==false?'checked':''}> شاگرد فعال است</label>`}
    <div class="row"><button class="btn primary" type="submit">${isNew?'ثبت شاگرد':'ذخیره'}</button><button class="btn ghost" type="button" data-act="openCoach" data-id="${cid}">بازگشت</button>${isNew?'':`<button class="btn danger" type="button" data-act="delStudent" data-id="${sid}" data-cid="${cid}" style="margin-inline-start:auto">حذف شاگرد</button>`}</div></form>`,mb=>{
    $('#sf',mb).addEventListener('submit',e=>{e.preventDefault();const name=$('#sName',mb).value.trim();if(!name)return;
      const d={...(sid?clone(S.students[sid]):{}),coachId:cid,name,phone:toEn($('#sPhone',mb).value.trim()),sessions:parseNum($('#sSess',mb).value)||12,fee:parseNum($('#sFee',mb).value)};
      if(isNew){const init=$('#sInit',mb).checked;const date=parseJ($('#sDate',mb).value);if(init&&!date){toast('تاریخ را به شکل ۱۴۰۵/۰۹/۰۸ وارد کنید');return}
        Object.assign(d,{active:true,createdAt:Date.now(),used:0,total:init?d.sessions:0});if(init)d.lastCharge=date;const nid=uid();const w=[{col:'students',id:nid,data:d}];
        if(init&&d.fee)w.push({col:'payments',id:uid(),data:{date,amount:d.fee,coachId:cid,studentId:nid,sessionsAdded:d.sessions,note:'بسته اول',createdAt:Date.now()}});putMany(w);
      }else{d.active=$('#sActive',mb).checked;d.total=parseNum($('#sTotal',mb).value);d.used=parseNum($('#sUsed',mb).value);const nc=$('#sCoach',mb).value;if(nc)d.coachId=nc;put('students',sid,d)}
      toast('ذخیره شد');openCoach(cid)});
  });
}

/* ---------- charge ---------- */
function chargeForm(col,id){
  const o=S[col][id];const cid=col==='coaches'?id:o.coachId;
  const defS=col==='coaches'?(o.pkgSessions||12):(o.sessions||12),defF=col==='coaches'?(o.pkgFee||0):(o.fee||0);const r=rem(o);
  openModal(`شارژ ${o.name}`,`<form class="f" id="chf">
    <div class="box"><div class="spread"><span>وضعیت فعلی</span><span class="pill ${status(o).k}">${status(o).t}</span></div></div>
    <div class="fg"><div class="field"><label for="chS">تعداد جلسات جدید</label><input id="chS" inputmode="numeric" value="${toFa(defS)}"></div>${moneyField('chA','مبلغ واریزی (تومان)',defF)}</div>
    <div class="fg">${dateField('chD','تاریخ واریز')}<div class="field"><label for="chN">توضیح</label><input id="chN" placeholder="مثلاً کارت‌به‌کارت، نقدی"></div></div>
    ${r!==0?`<label class="check"><input type="checkbox" id="chCarry" checked> ${r>0?`${n2(r)} جلسه باقی‌مانده به دوره جدید اضافه شود`:`${n2(-r)} جلسه بدهی از دوره جدید کم شود`}</label>`:''}
    <div class="row"><button class="btn primary" type="submit">شارژ و ثبت پرداخت</button><button class="btn ghost" type="button" data-act="openCoach" data-id="${cid}">بازگشت</button></div></form>`,mb=>{
    $('#chf',mb).addEventListener('submit',e=>{e.preventDefault();const ns=parseNum($('#chS',mb).value),amt=parseNum($('#chA',mb).value),date=parseJ($('#chD',mb).value);
      if(!date){toast('تاریخ را به شکل ۱۴۰۵/۰۹/۰۸ وارد کنید');return}if(!ns){toast('تعداد جلسات را وارد کنید');return}
      const carry=$('#chCarry',mb)?$('#chCarry',mb).checked:false;const d=clone(o);d.total=ns+(carry?r:0);d.used=0;d.lastCharge=date;
      const w=[{col,id,data:d}];if(amt)w.push({col:'payments',id:uid(),data:{date,amount:amt,coachId:cid,studentId:col==='students'?id:null,sessionsAdded:ns,note:$('#chN',mb).value.trim(),createdAt:Date.now()}});
      putMany(w);toast(`${n2(ns)} جلسه شارژ شد`);openCoach(cid)});
  });
}

/* ---------- attendance sheet ---------- */
function attendanceSheet(cid,date,start,end,aidIn){
  const c=S.coaches[cid];if(!c)return;const id=aidIn||attId(date,cid,start);const ex=S.attendance[id];
  const doc=ex?clone(ex):{date,coachId:cid,start:start||'',end:end||'',records:{},held:false,createdAt:Date.now()};
  const ts=tracksStudents(c);const studs=ts?studentsOf(cid).filter(s=>s.active!==false||doc.records[s.id]):[];
  const recs={};Object.entries(doc.records||{}).forEach(([k,v])=>{recs[k]=v.s});let held=ex?!!doc.held:true;
  const rows=()=>studs.map(s=>{const cur=recs[s.id];const st=status(s);return `<div class="att-row"><div style="min-width:0"><b>${esc(s.name)}</b><div class="label"><span class="pill ${st.k}" style="font-size:11px">${st.t}</span></div></div>
    <div class="seg" role="group" aria-label="${esc(s.name)}">${Object.entries(ATT).map(([k,t])=>`<button type="button" data-sid="${s.id}" data-s="${k}" class="${cur===k?'on':''}" aria-pressed="${cur===k}">${t}</button>`).join('')}</div></div>`}).join('');
  const html=`<div class="row"><span class="chip">${esc(modeName(c))}</span><span class="num">${esc(fmtJLong(date))} · ${toFa(date)}</span></div>
    <div class="fg"><div class="field"><label for="aStart">ساعت شروع</label><input id="aStart" type="time" value="${esc(doc.start)}"></div><div class="field"><label for="aEnd">ساعت پایان</label><input id="aEnd" type="time" value="${esc(doc.end)}"></div></div>
    ${ts?(studs.length?`<div class="spread"><span class="label" id="attCount"></span><div class="row"><button type="button" class="btn sm" data-all="present">همه حاضر</button><button type="button" class="btn sm ghost" data-all="">پاک کردن</button></div></div><div class="box" style="padding-block:2px" id="attRows">${rows()}</div>`
      :`<div class="empty" style="padding:16px">این مربی شاگرد فعالی ندارد. <button class="btn sm" data-act="newStudent" data-id="${cid}">+ شاگرد</button></div>`)
      :`<label class="check box"><input type="checkbox" id="aHeld" ${held?'checked':''}> سانس برگزار شد (یک جلسه از دوره مربی کم شود)</label><div class="label">${remBlock(c,'جلسات دوره')}</div>`}
    <div class="field"><label for="aNote">یادداشت جلسه</label><input id="aNote" value="${esc(doc.note||'')}"></div>
    <div class="row"><button class="btn primary" data-save>ذخیره حضور و غیاب</button>${ex?'<button class="btn danger" data-delatt>حذف این جلسه</button>':''}<button class="btn ghost" data-act="closeModal">بستن</button></div>`;
  openModal(`حضور و غیاب · ${c.name}`,html,mb=>{
    const count=()=>{const el=$('#attCount',mb);if(!el)return;const v=Object.values(recs);el.textContent=`${n2(v.filter(x=>x==='present').length)} حاضر · ${n2(v.filter(x=>x==='absent').length)} غایب · ${n2(v.filter(x=>x==='excused').length)} موجه · ${n2(studs.length-v.filter(Boolean).length)} بدون علامت`};
    count();
    mb.addEventListener('click',e=>{
      const b=e.target.closest('.seg button');if(b){const sid=b.dataset.sid;recs[sid]=recs[sid]===b.dataset.s?undefined:b.dataset.s;$$(`.seg button[data-sid="${sid}"]`,mb).forEach(x=>{const on=recs[sid]===x.dataset.s;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});count();return}
      const all=e.target.closest('[data-all]');if(all){studs.forEach(s=>{recs[s.id]=all.dataset.all||undefined});$('#attRows',mb).innerHTML=rows();count();return}
      if(e.target.closest('[data-save]')){save();return}
      const dl=e.target.closest('[data-delatt]');if(dl){arm(dl,()=>removeAttendance(id),'جلسه حذف و شمارش برگردد؟ دوباره بزنید');return}
    });
    function save(){
      const w=[];const newRecs={};
      Object.entries(doc.records||{}).forEach(([k,v])=>{if(!studs.some(s=>s.id===k))newRecs[k]=v});
      studs.forEach(s=>{const st=recs[s.id];const old=doc.records&&doc.records[s.id];const oldD=old?(+old.d||0):0;const newD=st?(old&&old.s===st?oldD:dedFor(st)):0;if(st)newRecs[s.id]={s:st,d:newD};
        const delta=newD-oldD;if(delta){const cur=clone(S.students[s.id]);cur.used=(+cur.used||0)+delta;w.push({col:'students',id:s.id,data:cur})}});
      const nd={...doc,start:$('#aStart',mb).value,end:$('#aEnd',mb).value,note:$('#aNote',mb).value.trim(),records:newRecs,updatedAt:Date.now()};
      if(!ts){const h=$('#aHeld',mb).checked;const oldD=doc.held?(doc.heldD==null?1:+doc.heldD):0;const newD=h?1:0;nd.held=h;nd.heldD=newD;const delta=newD-oldD;if(delta){const cc=clone(S.coaches[cid]);cc.used=(+cc.used||0)+delta;w.push({col:'coaches',id:cid,data:cc})}}
      const empty=ts?!Object.keys(newRecs).length:false;
      if(empty){if(ex)w.push({col:'attendance',id,del:true})}else w.push({col:'attendance',id,data:nd});
      putMany(w);closeModal();
      const warn=ts?studs.filter(s=>{const x=S.students[s.id];return x&&needsAlert(x)}).length:(needsAlert(S.coaches[cid])?1:0);
      toast(empty?'چیزی علامت نخورده بود':`حضور و غیاب ثبت شد${warn?` · ${n2(warn)} مورد نیاز به تمدید`:''}`);
    }
  });
}
function removeAttendance(id){const a=S.attendance[id];if(!a)return;const w=[{col:'attendance',id,del:true}];
  Object.entries(a.records||{}).forEach(([sid,r])=>{const s=S.students[sid];if(s&&+r.d){const d=clone(s);d.used=(+d.used||0)-(+r.d);w.push({col:'students',id:sid,data:d})}});
  if(a.held&&S.coaches[a.coachId]){const d=clone(S.coaches[a.coachId]);d.used=(+d.used||0)-(a.heldD==null?1:+a.heldD);w.push({col:'coaches',id:a.coachId,data:d})}
  putMany(w);closeModal();toast('جلسه حذف شد و شمارش برگشت')}
function extraSessionForm(){const cs=coachList().filter(c=>c.active!==false);if(!cs.length){toast('اول یک مربی اضافه کنید');return}
  openModal('جلسه خارج از برنامه',`<form class="f" id="xf"><div class="fg"><div class="field"><label for="xC">مربی</label><select id="xC">${cs.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>${dateField('xD','تاریخ',attDate)}</div>
    <div class="fg"><div class="field"><label for="xS">ساعت شروع</label><input id="xS" type="time" value="18:00" required></div><div class="field"><label for="xE">ساعت پایان</label><input id="xE" type="time" value="19:00"></div></div>
    <div class="row"><button class="btn primary" type="submit">ادامه به حضور و غیاب</button><button class="btn ghost" type="button" data-act="closeModal">انصراف</button></div></form>`,mb=>{
    $('#xf',mb).addEventListener('submit',e=>{e.preventDefault();const d=parseJ($('#xD',mb).value);if(!d){toast('تاریخ نامعتبر است');return}attDate=d;attendanceSheet($('#xC',mb).value,d,$('#xS',mb).value,$('#xE',mb).value)})})}
function studentHistory(sid){const s=S.students[sid];if(!s)return;const list=Object.values(S.attendance).filter(a=>a.records&&a.records[sid]).sort((a,b)=>b.date.localeCompare(a.date));
  const cnt={present:0,absent:0,excused:0};list.forEach(a=>cnt[a.records[sid].s]++);
  openModal('حضور '+s.name,`<div class="kpis"><div class="kpi"><div class="label">حاضر</div><div class="v num">${n2(cnt.present)}</div></div><div class="kpi"><div class="label">غایب</div><div class="v num">${n2(cnt.absent)}</div></div><div class="kpi"><div class="label">غیبت موجه</div><div class="v num">${n2(cnt.excused)}</div></div></div>
    ${remBlock(s,'دوره فعلی')}
    ${list.length?`<div class="tbl-wrap"><table><thead><tr><th>تاریخ</th><th>روز</th><th>ساعت</th><th>وضعیت</th><th>کسر</th></tr></thead><tbody>${list.map(a=>{const r=a.records[sid];return `<tr><td class="num">${toFa(a.date)}</td><td>${DAYNAME[weekdayOfJ(a.date)]}</td><td class="num">${toFa(a.start||'—')}</td><td><span class="pill ${r.s==='present'?'ok':r.s==='absent'?'done':'last'}">${ATT[r.s]}</span></td><td class="num">${+r.d?n2(r.d):'—'}</td></tr>`}).join('')}</tbody></table></div>`:'<div class="empty" style="padding:16px">هنوز حضور و غیابی برای این شاگرد ثبت نشده است.</div>'}
    <div class="row"><button class="btn ghost" data-act="openCoach" data-id="${s.coachId}">بازگشت به مربی</button></div>`)}

/* ---------- income & expense ---------- */
function incomeForm(){const cs=coachList();const def=finMonth===monthKey(jToday())?jToday():finMonth+'/01';
  openModal('درآمد جدید',`<form class="f" id="inf"><div class="fg">${dateField('iD','تاریخ',def)}${moneyField('iA','مبلغ (تومان)')}</div>
    <div class="fg"><div class="field"><label for="iC">از طرف</label><select id="iC"><option value="">سایر (فروش مکمل، بوفه، …)</option>${cs.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select><span class="hint">برای شارژ جلسات از دکمه «شارژ» در صفحه مربی استفاده کنید.</span></div>
    <div class="field"><label for="iN">توضیح</label><input id="iN"></div></div>
    <div class="row"><button class="btn primary" type="submit">ثبت درآمد</button><button class="btn ghost" type="button" data-act="closeModal">انصراف</button></div></form>`,mb=>{
    $('#inf',mb).addEventListener('submit',e=>{e.preventDefault();const date=parseJ($('#iD',mb).value),amt=parseNum($('#iA',mb).value);if(!date){toast('تاریخ نامعتبر است');return}if(!amt){toast('مبلغ را وارد کنید');return}
      put('payments',uid(),{date,amount:amt,coachId:$('#iC',mb).value||null,studentId:null,sessionsAdded:0,note:$('#iN',mb).value.trim(),createdAt:Date.now()});toast('درآمد ثبت شد');closeModal()})})}
function expenseForm(){const def=finMonth===monthKey(jToday())?jToday():finMonth+'/01';
  openModal('هزینه جدید',`<form class="f" id="exf"><div class="fg">${dateField('eD','تاریخ',def)}${moneyField('eA','مبلغ (تومان)')}</div>
    <div class="fg"><div class="field"><label for="eC">دسته</label><select id="eC">${EXP_CATS.map(c=>`<option>${c}</option>`).join('')}</select></div><div class="field"><label for="eN">توضیح</label><input id="eN" placeholder="مثلاً قبض برق آذر"></div></div>
    <label class="check"><input type="checkbox" id="eR"> هزینه ثابت ماهانه است (برای کپی در ماه بعد)</label>
    <div class="row"><button class="btn primary" type="submit">ثبت هزینه</button><button class="btn ghost" type="button" data-act="closeModal">انصراف</button></div></form>`,mb=>{
    $('#exf',mb).addEventListener('submit',e=>{e.preventDefault();const date=parseJ($('#eD',mb).value),amt=parseNum($('#eA',mb).value);if(!date){toast('تاریخ نامعتبر است');return}if(!amt){toast('مبلغ را وارد کنید');return}
      put('expenses',uid(),{date,amount:amt,category:$('#eC',mb).value,note:$('#eN',mb).value.trim(),recurring:$('#eR',mb).checked,createdAt:Date.now()});toast('هزینه ثبت شد');closeModal()})})}

/* ---------- coach detail ---------- */
function openCoach(id){
  const build=()=>{const c=S.coaches[id];if(!c)return '<div class="empty">این مربی حذف شده است.</div>';
    const k=monthKey(jToday());const allPays=Object.entries(S.payments).filter(([,p])=>p.coachId===id).map(([pid,p])=>({id:pid,...p})).sort((a,b)=>b.date.localeCompare(a.date));
    const monthPaid=sum(allPays.filter(p=>monthKey(p.date)===k));const today=jToday();const todaySlot=sortSlots(c.slots).find(s=>+s.day===new Date().getDay());
    let core;
    if(tracksStudents(c)){const st=studentsOf(id);
      core=`<div class="spread"><h3>شاگردان (${n2(st.filter(s=>s.active!==false).length)} فعال)</h3><div class="row"><button class="btn sm" data-act="att" data-cid="${id}" data-date="${today}" data-start="${esc(todaySlot?todaySlot.start:'')}" data-end="${esc(todaySlot?todaySlot.end:'')}">حضور و غیاب امروز</button><button class="btn sm primary" data-act="newStudent" data-id="${id}">+ شاگرد</button></div></div>
      <div class="box" style="padding-block:4px">${st.length?st.map(s=>{const sst=status(s);return `<div class="st-row"><div style="min-width:0"><div class="spread"><b>${esc(s.name)}</b><span class="pill ${sst.k}">${sst.t}</span></div><div class="label num">${n2(s.used||0)} از ${n2(s.total||0)} جلسه${s.phone?' · '+esc(toFa(s.phone)):''}${s.lastCharge?' · آخرین شارژ '+toFa(s.lastCharge):''}</div></div>
        <div class="acts"><button class="btn sm" data-act="charge" data-col="students" data-id="${s.id}">شارژ</button><button class="btn sm ghost" data-act="history" data-id="${s.id}">حضورها</button><button class="btn sm ghost" data-act="editStudent" data-cid="${id}" data-id="${s.id}">ویرایش</button></div></div>`}).join(''):'<div class="muted" style="padding:12px 0">هنوز شاگردی ثبت نشده. با «+ شاگرد» یا «ورود از اکسل» اضافه کنید.</div>'}</div>`;
    }else{const st=status(c);
      core=`<div class="box"><div class="spread"><div><div class="label">جلسات باقی‌مانده این دوره</div><div class="big-rem num" style="color:var(--${st.k==='ok'?'ink':st.k==='last'?'warn':'bad'})">${n2(rem(c))}</div></div>
        <div class="row"><button class="btn primary" data-act="att" data-cid="${id}" data-date="${today}" data-start="${esc(todaySlot?todaySlot.start:'')}" data-end="${esc(todaySlot?todaySlot.end:'')}">ثبت سانس امروز</button><button class="btn" data-act="charge" data-col="coaches" data-id="${id}">شارژ دوره جدید</button></div></div>
        ${remBlock(c,'استفاده‌شده')}</div>`}
    const recent=Object.entries(S.attendance).filter(([,a])=>a.coachId===id).sort((a,b)=>b[1].date.localeCompare(a[1].date)).slice(0,5);
    return `<div class="row"><i class="dot" style="background:${esc(c.color)}"></i><span class="chip">${esc(modeName(c))}</span>${c.active===false?'<span class="pill off">غیرفعال</span>':''}</div>
      <div class="muted" style="font-size:14px">${esc(scheduleText(c))}</div>
      ${c.phone?`<div class="row"><span class="label">تماس:</span><span class="num" style="user-select:all">${esc(toFa(c.phone))}</span></div>`:''}
      ${c.notes?`<div class="muted" style="font-size:14px">${esc(c.notes)}</div>`:''}
      ${core}
      ${recent.length?`<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">${recent.map(([aid,a])=>sessCard({c:{id,...c},start:a.start,end:a.end,id:aid,planned:true})).join('')}</div>`:''}
      <div class="kpis"><div class="kpi"><div class="label">پرداختی ${monthLabel(k)}</div><div class="v num" style="font-size:18px">${money(monthPaid)}</div></div><div class="kpi"><div class="label">مجموع پرداختی‌ها</div><div class="v num" style="font-size:18px">${money(sum(allPays))}</div></div></div>
      ${allPays.length?`<div class="tbl-wrap"><table><thead><tr><th>تاریخ</th><th>بابت</th><th>جلسه</th><th>مبلغ</th></tr></thead><tbody>${allPays.slice(0,8).map(p=>`<tr><td class="num">${toFa(p.date)}</td><td class="wrap-text">${esc([S.students[p.studentId]&&S.students[p.studentId].name,p.note].filter(Boolean).join(' · ')||'—')}</td><td class="num">${p.sessionsAdded?n2(p.sessionsAdded):'—'}</td><td class="num">${money(p.amount)}</td></tr>`).join('')}</tbody></table></div>`:''}
      <div class="row"><button class="btn" data-act="msg" data-id="${id}">پیام اطلاع‌رسانی به مربی</button><button class="btn ghost" data-act="editCoach" data-id="${id}">ویرایش مربی</button>${tracksStudents(c)?`<button class="btn ghost" data-act="importExcel" data-cid="${id}">ورود شاگردان از اکسل</button>`:''}</div>`};
  if(!S.coaches[id])return;
  openModal(S.coaches[id].name,build(),null,()=>{const mb=$('#mb');if(mb&&S.coaches[id]){const t=mb.closest('.modal').scrollTop;mb.innerHTML=build();mb.closest('.modal').scrollTop=t}});
}
function waNumber(p){let d=toEn(p).replace(/\D/g,'');if(d.startsWith('00'))d=d.slice(2);if(d.startsWith('0'))d='98'+d.slice(1);return d}
function msgModal(id){const c=S.coaches[id];const t=coachMessage({id,...c});
  openModal('پیام برای '+c.name,`<div class="muted" style="font-size:14px">متن را کپی کنید و برای مربی بفرستید${c.phone?' (شماره: <span class="num" style="user-select:all">'+esc(toFa(c.phone))+'</span>)':''}.</div><textarea class="msg" id="msgT">${esc(t)}</textarea>
  <div class="row"><button class="btn primary" data-act="copyMsg">کپی متن</button>${c.phone?`<a class="btn" id="waLink" href="https://wa.me/${waNumber(c.phone)}?text=${encodeURIComponent(t)}" target="_blank" rel="noopener">ارسال در واتس‌اپ</a><a class="btn" href="sms:${esc(toEn(c.phone))}?body=${encodeURIComponent(t)}">پیامک</a>`:''}<button class="btn ghost" data-act="openCoach" data-id="${id}">بازگشت</button></div>`)}

/* ---------- Excel ---------- */
const XLSX_URL='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
function loadXLSX(){if(window.XLSX)return Promise.resolve(window.XLSX);return new Promise((res,rej)=>{const s=document.createElement('script');s.src=XLSX_URL;s.onload=()=>window.XLSX?res(window.XLSX):rej(new Error('x'));s.onerror=()=>rej(new Error('x'));document.head.appendChild(s)})}
async function withXLSX(fn){try{const X=await loadXLSX();return await fn(X)}catch(e){console.error(e);toast(e&&e.message&&e.message!=='x'?'خطا در فایل اکسل: '+e.message:'کتابخانه اکسل بار نشد. یک بار با اینترنت باز کنید.')}}
function makeBook(X){const wb=X.utils.book_new();wb.Workbook={Views:[{RTL:true}]};return wb}
function addSheet(X,wb,name,rows,widths){const ws=X.utils.aoa_to_sheet(rows);if(widths)ws['!cols']=widths.map(w=>({wch:w}));ws['!views']=[{RTL:true}];X.utils.book_append_sheet(wb,ws,safeSheet(name,wb))}
function safeSheet(n,wb){let s=String(n||'برگه').replace(/[\\\/\?\*\[\]:]/g,' ').trim().slice(0,31)||'برگه';let k=s,i=2;while(wb.SheetNames.includes(k)){k=(s.slice(0,28)+' '+i++)}return k}
function saveBook(X,wb,name){X.writeFile(wb,name,{compression:true})}
const H={
  coaches:['شناسه','نام','تلفن','نوع قرارداد','عنوان سفارشی','شمارش جلسات','روزها و ساعت‌ها','جلسات هر دوره','مبلغ هر دوره','جلسات کل','جلسات استفاده‌شده','جلسات باقی‌مانده','آخرین شارژ','فعال','یادداشت','رنگ'],
  students:['شناسه','شناسه مربی','مربی','نام شاگرد','تلفن','جلسات هر بسته','مبلغ هر بسته','جلسات کل','جلسات استفاده‌شده','جلسات باقی‌مانده','آخرین شارژ','فعال'],
  payments:['شناسه','تاریخ','مبلغ','شناسه مربی','مربی','شناسه شاگرد','شاگرد','جلسات اضافه‌شده','توضیح'],
  expenses:['شناسه','تاریخ','مبلغ','دسته','توضیح','ثابت ماهانه'],
  attendance:['شناسه جلسه','تاریخ','شناسه مربی','مربی','شروع','پایان','شناسه شاگرد','شاگرد','وضعیت','کسر جلسه','یادداشت']
};
const SHEET={coaches:'مربی‌ها',students:'شاگردان',payments:'پرداخت‌ها',expenses:'مخارج',attendance:'حضور و غیاب'};
const slotsToText=sl=>sortSlots(sl).map(s=>`${DAYNAME[s.day]} ${s.start||''}${s.end?'-'+s.end:''}`).join(' | ');
function textToSlots(t){const out=[];String(t||'').split(/[|،,]/).forEach(p=>{p=toEn(p).trim();if(!p)return;const day=DAYS.find(d=>normName(p).startsWith(normName(d.n)));if(!day)return;const tm=p.match(/(\d{1,2}:\d{2})(?:\s*-\s*(\d{1,2}:\d{2}))?/);const fx=x=>x?x.padStart(5,'0'):'';out.push({day:day.d,start:tm?fx(tm[1]):'',end:tm?fx(tm[2]):''})});return out}
const yes=v=>!['خیر','no','false','0','غیرفعال'].includes(normName(v));
function exportBackup(){withXLSX(X=>{const wb=makeBook(X);
  addSheet(X,wb,'_gymmoon',[['جیم مون - فایل پشتیبان کامل'],['نسخه',APP_VERSION],['تاریخ',jToday()],['این برگه را پاک نکنید؛ برنامه با آن فایل پشتیبان را می‌شناسد.']],[30,20]);
  addSheet(X,wb,SHEET.coaches,[H.coaches,...Object.entries(S.coaches).map(([id,c])=>[id,c.name,c.phone||'',(MODES[c.mode]||MODES.rent).t,c.customLabel||'',tracksStudents(c)?'شاگرد':'مربی',slotsToText(c.slots),c.pkgSessions||0,c.pkgFee||0,c.total||0,c.used||0,rem(c),c.lastCharge||'',c.active===false?'خیر':'بله',c.notes||'',c.color||''])],[12,22,14,18,16,10,40,10,14,8,8,8,12,6,24,9]);
  addSheet(X,wb,SHEET.students,[H.students,...Object.entries(S.students).map(([id,s])=>[id,s.coachId,(S.coaches[s.coachId]||{}).name||'',s.name,s.phone||'',s.sessions||0,s.fee||0,s.total||0,s.used||0,rem(s),s.lastCharge||'',s.active===false?'خیر':'بله'])],[12,12,18,22,14,10,14,8,8,8,12,6]);
  addSheet(X,wb,SHEET.payments,[H.payments,...Object.entries(S.payments).sort((a,b)=>a[1].date.localeCompare(b[1].date)).map(([id,p])=>[id,p.date,p.amount,p.coachId||'',(S.coaches[p.coachId]||{}).name||'',p.studentId||'',(S.students[p.studentId]||{}).name||'',p.sessionsAdded||0,p.note||''])],[12,12,14,12,18,12,18,8,24]);
  addSheet(X,wb,SHEET.expenses,[H.expenses,...Object.entries(S.expenses).sort((a,b)=>a[1].date.localeCompare(b[1].date)).map(([id,e])=>[id,e.date,e.amount,e.category||'',e.note||'',e.recurring?'بله':'خیر'])],[12,12,14,22,26,8]);
  const ar=[H.attendance];Object.entries(S.attendance).sort((a,b)=>a[1].date.localeCompare(b[1].date)).forEach(([id,a])=>{const cn=(S.coaches[a.coachId]||{}).name||'';const recs=Object.entries(a.records||{});
    if(!recs.length)ar.push([id,a.date,a.coachId,cn,a.start||'',a.end||'','','',a.held?'سانس برگزار شد':'برگزار نشد',a.held?(a.heldD==null?1:a.heldD):0,a.note||'']);
    recs.forEach(([sid,r])=>ar.push([id,a.date,a.coachId,cn,a.start||'',a.end||'',sid,(S.students[sid]||{}).name||'',ATT[r.s]||r.s,r.d||0,a.note||'']))});
  addSheet(X,wb,SHEET.attendance,ar,[22,12,12,18,7,7,12,20,14,8,20]);
  saveBook(X,wb,`gym-moon-backup-${jToday().replace(/\//g,'-')}.xlsx`);settings.lastBackup=Date.now();saveSettings();toast('فایل پشتیبان ساخته شد');render()})}
function exportCoaches(){withXLSX(X=>{const wb=makeBook(X);const cs=coachList().filter(c=>tracksStudents(c));if(!cs.length){toast('مربی شاگرد‌محوری ثبت نشده');return}
  cs.forEach(c=>addSheet(X,wb,c.name,[['نام شاگرد','تلفن','تعداد جلسات','جلسات باقی‌مانده','مبلغ','آخرین شارژ','فعال'],...studentsOf(c.id).map(s=>[s.name,s.phone||'',s.total||0,rem(s),s.fee||0,s.lastCharge||'',s.active===false?'خیر':'بله'])],[24,14,12,14,14,12,6]));
  saveBook(X,wb,`gym-moon-students-${jToday().replace(/\//g,'-')}.xlsx`);toast('فایل شاگردان ساخته شد')})}
function downloadTemplate(){withXLSX(X=>{const wb=makeBook(X);const hdr=['نام شاگرد','تلفن','تعداد جلسات','جلسات باقی‌مانده','مبلغ','تاریخ شارژ'];
  addSheet(X,wb,'روژن',[hdr,['سارا محمدی','09121234567',12,8,4000000,jToday()],['نگار رحیمی','09351234567',12,12,4000000,jToday()]],[22,14,12,14,12,12]);
  addSheet(X,wb,'محمد',[hdr,['علی کریمی','09191234567',12,3,4000000,'1405/08/20']],[22,14,12,14,12,12]);
  addSheet(X,wb,'راهنما',[['راهنمای فایل ورود شاگردان'],['هر برگه (Sheet) = یک مربی. اسم برگه را اسم مربی بگذارید.'],['یا همه را در یک برگه بنویسید و یک ستون «مربی» اضافه کنید.'],['فقط ستون «نام شاگرد» لازم است؛ بقیه اختیاری‌اند.'],['اگر «جلسات باقی‌مانده» را ننویسید، برابر «تعداد جلسات» در نظر گرفته می‌شود.'],['تاریخ‌ها شمسی و به شکل ۱۴۰۵/۰۹/۰۸ باشند.'],['این برگه «راهنما» موقع ورود نادیده گرفته می‌شود.']],[70]);
  saveBook(X,wb,'gym-moon-template.xlsx');toast('فایل نمونه ساخته شد')})}
const FIELDS=[['coach',['مربی','coach','trainer']],['name',['نام','اسم','name','شاگرد','student']],['phone',['تلفن','موبایل','شماره','همراه','تماس','phone','mobile','tel']],['remaining',['باقی','مانده','remaining','left']],['used',['استفاده','گذرانده','برگزار','used']],['total',['جلسات','جلسه','تعداد','بسته','sessions','total']],['fee',['مبلغ','شهریه','هزینه','قیمت','fee','price','amount']],['date',['تاریخ','date']],['active',['فعال','active']]];
const nh=h=>normName(h).replace(/[\s_\-:.()]/g,'');
function mapHeader(row){const m={};(row||[]).forEach((h,i)=>{const x=nh(h);if(!x||x==='ردیف'||x==='#')return;for(const[f,keys]of FIELDS){if(m[f]!=null)continue;if(keys.some(k=>x.includes(nh(k)))){m[f]=i;break}}});return m}
function parseSheetRows(rows){let hi=-1,m={},best=0;for(let i=0;i<Math.min(10,rows.length);i++){const mm=mapHeader(rows[i]);const score=Object.keys(mm).length;if(mm.name!=null&&score>best){best=score;hi=i;m=mm}}
  if(hi<0){m={name:0}}const out=[];
  rows.slice(hi+1).forEach(r=>{const g=f=>m[f]!=null?r[m[f]]:'';const name=String(g('name')||'').trim();if(!name||/^(جمع|total|sum)/i.test(name)||/^[\d۰-۹\s.,]+$/.test(name))return;
    const n=f=>{const v=g(f);return v===''||v==null?null:parseNum(v)};
    out.push({name,phone:toEn(String(g('phone')||'')).replace(/[^\d+]/g,''),total:n('total'),used:n('used'),remaining:n('remaining'),fee:n('fee'),date:parseJ(String(g('date')||'')),coach:String(g('coach')||'').trim(),active:g('active')===''?true:yes(g('active'))})});
  return {rows:out,header:hi>=0}}
function importExcel(fixedCoach){
  openModal('ورود از اکسل',`<div class="drop"><div>فایل اکسل شاگردان (xlsx، xls یا csv) یا فایل پشتیبان جیم مون را انتخاب کنید.</div><input type="file" id="xlFile" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"><button class="btn sm ghost" data-act="template">دریافت فایل نمونه</button></div><div id="xlOut"></div>`,mb=>{
    $('#xlFile',mb).addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;$('#xlOut',mb).innerHTML='<div class="muted">در حال خواندن فایل…</div>';
      withXLSX(async X=>{const buf=await f.arrayBuffer();const wb=X.read(buf,{type:'array'});
        if(wb.SheetNames.includes('_gymmoon'))return showRestore(X,wb,mb);
        const groups=[];wb.SheetNames.forEach(sn=>{if(normName(sn)==='راهنما')return;const rows=X.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:false});const p=parseSheetRows(rows);if(!p.rows.length)return;
          if(fixedCoach){groups.push({name:S.coaches[fixedCoach].name,rows:p.rows,fixed:fixedCoach});return}
          const byC={};p.rows.forEach(r=>{const k=r.coach||sn;(byC[k]=byC[k]||[]).push(r)});Object.entries(byC).forEach(([k,rs])=>groups.push({name:k,rows:rs}))});
        if(fixedCoach&&groups.length>1){const all=groups.flatMap(g=>g.rows);groups.length=0;groups.push({name:S.coaches[fixedCoach].name,rows:all,fixed:fixedCoach})}
        if(!groups.length){$('#xlOut',mb).innerHTML='<div class="banner">شاگردی در فایل پیدا نشد. ستونی با عنوان «نام» یا «نام شاگرد» لازم است.</div>';return}
        showPreview(groups,mb)})});
  })}
function findCoachByName(n){const k=normName(n);const e=Object.entries(S.coaches).find(([,c])=>normName(c.name)===k);return e?e[0]:null}
function showPreview(groups,mb){
  const out=$('#xlOut',mb);const names=coachList().map(c=>c.name);
  out.innerHTML=`<div class="f" style="display:grid;gap:14px"><div class="fg"><div class="field"><label for="xDefS">جلسات پیش‌فرض (اگر در فایل نبود)</label><input id="xDefS" inputmode="numeric" value="۱۲"></div>${moneyField('xDefF','مبلغ پیش‌فرض بسته (اگر در فایل نبود)')}</div>
    <label class="check"><input type="checkbox" id="xUpd" checked> شاگردان هم‌نام را به‌روزرسانی کن (تکراری نساز)</label>
    <datalist id="coachNames">${names.map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
    ${groups.map((g,i)=>{const cid=g.fixed||findCoachByName(g.name);return `<div class="box"><div class="spread"><div class="field" style="flex:1;min-width:200px"><label for="xg${i}">مربی</label><input id="xg${i}" list="coachNames" value="${esc(g.name)}" ${g.fixed?'disabled':''}></div><span class="pill ${cid?'ok':'last'}" id="xgs${i}">${cid?'مربی موجود':'مربی جدید ساخته می‌شود'}</span></div>
      <div class="tbl-wrap"><table><thead><tr><th>نام</th><th>تلفن</th><th>کل</th><th>باقی‌مانده</th><th>مبلغ</th></tr></thead><tbody>${g.rows.slice(0,6).map(r=>`<tr><td>${esc(r.name)}</td><td class="num">${esc(toFa(r.phone))||'—'}</td><td class="num">${r.total!=null?n2(r.total):'—'}</td><td class="num">${r.remaining!=null?n2(r.remaining):r.used!=null&&r.total!=null?n2(r.total-r.used):'—'}</td><td class="num">${r.fee?n2(r.fee):'—'}</td></tr>`).join('')}</tbody></table></div>
      <div class="label">${n2(g.rows.length)} شاگرد${g.rows.length>6?' (۶ ردیف اول نمایش داده شده)':''}</div></div>`}).join('')}
    <div class="row"><button class="btn primary" id="xGo">وارد کردن ${n2(groups.reduce((s,g)=>s+g.rows.length,0))} شاگرد</button><button class="btn ghost" data-act="closeModal">انصراف</button></div></div>`;
  groups.forEach((g,i)=>{const inp=$('#xg'+i,out);if(!inp||g.fixed)return;inp.addEventListener('input',()=>{const ok=findCoachByName(inp.value);const p=$('#xgs'+i,out);p.className='pill '+(ok?'ok':'last');p.textContent=ok?'مربی موجود':'مربی جدید ساخته می‌شود'})});
  $('#xGo',out).addEventListener('click',()=>{
    const defS=parseNum($('#xDefS',out).value)||12,defF=parseNum($('#xDefF',out).value),upd=$('#xUpd',out).checked;const w=[];let nC=0,nS=0,nU=0;const made={};
    groups.forEach((g,i)=>{const cname=g.fixed?null:$('#xg'+i,out).value.trim()||g.name;let cid=g.fixed||findCoachByName(cname)||made[normName(cname)];
      if(!cid){cid=uid();made[normName(cname)]=cid;nC++;const fee=(g.rows.find(r=>r.fee)||{}).fee||defF;const ses=(g.rows.find(r=>r.total)||{}).total||defS;
        const c={name:cname,phone:'',mode:'student',customLabel:'',trackBy:'student',slots:[],pkgSessions:ses,pkgFee:fee,total:0,used:0,notes:'از اکسل',active:true,color:COLORS[(Object.keys(S.coaches).length+nC-1)%COLORS.length],createdAt:Date.now()};
        S.coaches[cid]=c;w.push({col:'coaches',id:cid,data:c})}
      g.rows.forEach(r=>{const total=r.total!=null?r.total:(r.remaining!=null?r.remaining:defS);let used=r.used!=null?r.used:(r.remaining!=null?Math.max(0,total-r.remaining):0);if(r.remaining!=null&&r.total!=null)used=r.total-r.remaining;
        const ex=upd&&Object.entries(S.students).find(([,s])=>s.coachId===cid&&normName(s.name)===normName(r.name));
        const base=ex?clone(ex[1]):{coachId:cid,createdAt:Date.now(),sessions:r.total||defS,fee:0};
        const d={...base,name:r.name,phone:r.phone||base.phone||'',total,used,fee:r.fee!=null?r.fee:(base.fee||defF||0),sessions:r.total||base.sessions||defS,active:r.active!==false};if(r.date)d.lastCharge=r.date;
        if(ex){nU++;w.push({col:'students',id:ex[0],data:d})}else{nS++;const sid=uid();S.students[sid]=d;w.push({col:'students',id:sid,data:d})}})});
    putMany(w);closeModal();toast(`${n2(nS)} شاگرد جدید${nU?`، ${n2(nU)} به‌روزرسانی`:''}${nC?`، ${n2(nC)} مربی جدید`:''} وارد شد`);
    if(nC)setTimeout(()=>toast('برای مربی‌های جدید روز و ساعت کلاس را از «ویرایش مربی» تنظیم کنید'),3000);
  });
}
function showRestore(X,wb,mb){
  const rd=name=>wb.Sheets[name]?X.utils.sheet_to_json(wb.Sheets[name],{defval:'',raw:false}):[];
  const n={coaches:{},students:{},payments:{},expenses:{},attendance:{}};const modeOf=t=>(Object.entries(MODES).find(([,m])=>normName(m.t)===normName(t))||['custom'])[0];
  rd(SHEET.coaches).forEach(r=>{const name=String(r['نام']||'').trim();if(!name)return;const id=String(r['شناسه']||'').trim()||uid();const mode=r['نوع قرارداد']?modeOf(r['نوع قرارداد']):'rent';
    const total=parseNum(r['جلسات کل']);let used=parseNum(r['جلسات استفاده‌شده']);const rm=r['جلسات باقی‌مانده'];if(rm!==''&&parseNum(rm)!==total-used)used=total-parseNum(rm);
    n.coaches[id]={name,phone:toEn(r['تلفن']||''),mode,customLabel:mode==='custom'?String(r['عنوان سفارشی']||r['نوع قرارداد']||''):String(r['عنوان سفارشی']||''),trackBy:mode==='student'||(mode==='custom'&&normName(r['شمارش جلسات'])==='شاگرد')?'student':'coach',
      slots:textToSlots(r['روزها و ساعت‌ها']),pkgSessions:parseNum(r['جلسات هر دوره'])||12,pkgFee:parseNum(r['مبلغ هر دوره']),total,used,lastCharge:parseJ(r['آخرین شارژ'])||'',active:yes(r['فعال']),notes:String(r['یادداشت']||''),color:/^#[0-9a-f]{6}$/i.test(r['رنگ'])?r['رنگ']:COLORS[Object.keys(n.coaches).length%COLORS.length],createdAt:Date.now()}});
  const cByName=nm=>{const k=normName(nm);const e=Object.entries(n.coaches).find(([,c])=>normName(c.name)===k);return e?e[0]:null};
  rd(SHEET.students).forEach(r=>{const name=String(r['نام شاگرد']||'').trim();if(!name)return;let cid=String(r['شناسه مربی']||'').trim();if(!n.coaches[cid])cid=cByName(r['مربی']);if(!cid)return;const id=String(r['شناسه']||'').trim()||uid();
    const total=parseNum(r['جلسات کل']);let used=parseNum(r['جلسات استفاده‌شده']);const rm=r['جلسات باقی‌مانده'];if(rm!==''&&parseNum(rm)!==total-used)used=total-parseNum(rm);
    n.students[id]={coachId:cid,name,phone:toEn(r['تلفن']||''),sessions:parseNum(r['جلسات هر بسته'])||12,fee:parseNum(r['مبلغ هر بسته']),total,used,lastCharge:parseJ(r['آخرین شارژ'])||'',active:yes(r['فعال']),createdAt:Date.now()}});
  rd(SHEET.payments).forEach(r=>{const date=parseJ(r['تاریخ']);const amount=parseNum(r['مبلغ']);if(!date||!amount)return;let cid=String(r['شناسه مربی']||'').trim();if(cid&&!n.coaches[cid])cid=cByName(r['مربی'])||null;const sid=String(r['شناسه شاگرد']||'').trim();
    n.payments[String(r['شناسه']||'').trim()||uid()]={date,amount,coachId:cid||null,studentId:n.students[sid]?sid:null,sessionsAdded:parseNum(r['جلسات اضافه‌شده']),note:String(r['توضیح']||''),createdAt:Date.now()}});
  rd(SHEET.expenses).forEach(r=>{const date=parseJ(r['تاریخ']);const amount=parseNum(r['مبلغ']);if(!date||!amount)return;n.expenses[String(r['شناسه']||'').trim()||uid()]={date,amount,category:String(r['دسته']||'سایر'),note:String(r['توضیح']||''),recurring:normName(r['ثابت ماهانه'])==='بله',createdAt:Date.now()}});
  const sOf=t=>(Object.entries(ATT).find(([,v])=>normName(v)===normName(t))||[null])[0];
  rd(SHEET.attendance).forEach(r=>{const date=parseJ(r['تاریخ']);let cid=String(r['شناسه مربی']||'').trim();if(!n.coaches[cid])cid=cByName(r['مربی']);if(!date||!cid)return;const id=String(r['شناسه جلسه']||'').trim()||attId(date,cid,r['شروع']);
    const a=n.attendance[id]=n.attendance[id]||{date,coachId:cid,start:String(r['شروع']||''),end:String(r['پایان']||''),records:{},held:false,note:String(r['یادداشت']||''),createdAt:Date.now()};
    const sid=String(r['شناسه شاگرد']||'').trim();const st=sOf(r['وضعیت']);if(sid&&st)a.records[sid]={s:st,d:parseNum(r['کسر جلسه'])};else if(normName(r['وضعیت'])===normName('سانس برگزار شد')){a.held=true;a.heldD=parseNum(r['کسر جلسه'])}});
  const cnt=c=>n2(Object.keys(n[c]).length);
  $('#xlOut',mb).innerHTML=`<div class="box"><h3>فایل پشتیبان جیم مون</h3><div class="muted">${cnt('coaches')} مربی · ${cnt('students')} شاگرد · ${cnt('payments')} پرداخت · ${cnt('expenses')} هزینه · ${cnt('attendance')} جلسه حضور و غیاب</div>
    <div class="banner" style="margin:0">با بازگردانی، همه اطلاعات فعلی این دستگاه (${n2(totalDocs())} رکورد) با محتوای این فایل جایگزین می‌شود.</div>
    <div class="row"><button class="btn danger" id="rGo">جایگزینی اطلاعات با این فایل</button><button class="btn ghost" data-act="closeModal">انصراف</button></div></div>`;
  $('#rGo',mb).addEventListener('click',e=>arm(e.currentTarget,()=>{replaceAll(n).then(()=>{closeModal();toast('اطلاعات از فایل پشتیبان بازگردانی شد')})},'مطمئنید؟ دوباره بزنید'));
}

/* ---------- sample data ---------- */
function loadSample(){
  const t=jToday();const mk=monthKey(t);const pm=shiftMonth(mk,-1);const w=[];const add=(col,id,data)=>w.push({col,id,data:{...data,sample:true}});
  add('coaches','s_c1',{name:'نمونه: سارا کریمی',phone:'09120000001',mode:'rent',customLabel:'',trackBy:'coach',slots:[{day:6,start:'15:00',end:'17:00'},{day:1,start:'18:00',end:'19:00'},{day:3,start:'15:00',end:'17:00'}],pkgSessions:12,pkgFee:6000000,total:12,used:11,lastCharge:pm+'/03',notes:'سانس یوگا',active:true,color:COLORS[0],createdAt:1});
  add('coaches','s_c2',{name:'نمونه: روژن',phone:'09120000002',mode:'student',customLabel:'',trackBy:'student',slots:[{day:0,start:'18:30',end:'20:00'},{day:2,start:'18:30',end:'20:00'},{day:4,start:'10:00',end:'11:30'}],pkgSessions:12,pkgFee:4000000,total:0,used:0,notes:'بدنسازی بانوان',active:true,color:COLORS[1],createdAt:2});
  add('coaches','s_c3',{name:'نمونه: محمد',phone:'',mode:'student',customLabel:'',trackBy:'student',slots:[{day:0,start:'18:30',end:'20:00'},{day:2,start:'19:00',end:'20:30'}],pkgSessions:12,pkgFee:3500000,total:0,used:0,notes:'هم‌زمان با کلاس روژن',active:true,color:COLORS[2],createdAt:3});
  [['s_s1','s_c2','نمونه: سارا محمدی',12,5],['s_s2','s_c2','نمونه: نگار رحیمی',12,11],['s_s3','s_c2','نمونه: مینا حسینی',12,12],['s_s4','s_c2','نمونه: الهام نوری',12,2],['s_s5','s_c3','نمونه: علی کریمی',12,9],['s_s6','s_c3','نمونه: رضا صادقی',12,11]].forEach(([id,cid,name,total,used],i)=>add('students',id,{coachId:cid,name,phone:'',sessions:12,fee:cid==='s_c2'?4000000:3500000,total,used,lastCharge:i%2?pm+'/20':mk+'/01',active:true,createdAt:i}));
  add('payments','s_p1',{date:mk+'/01',amount:4000000,coachId:'s_c2',studentId:'s_s4',sessionsAdded:12,note:'کارت به کارت',createdAt:1});
  add('payments','s_p2',{date:mk+'/02',amount:3500000,coachId:'s_c3',studentId:'s_s5',sessionsAdded:12,note:'',createdAt:2});
  add('payments','s_p3',{date:pm+'/03',amount:6000000,coachId:'s_c1',studentId:null,sessionsAdded:12,note:'',createdAt:3});
  add('payments','s_p4',{date:pm+'/20',amount:4000000,coachId:'s_c2',studentId:'s_s2',sessionsAdded:12,note:'',createdAt:4});
  add('payments','s_p5',{date:pm+'/22',amount:3500000,coachId:'s_c3',studentId:'s_s6',sessionsAdded:12,note:'',createdAt:5});
  add('payments','s_p6',{date:mk+'/03',amount:1200000,coachId:null,studentId:null,sessionsAdded:0,note:'فروش مکمل',createdAt:6});
  add('expenses','s_e1',{date:pm+'/01',amount:8000000,category:'اجاره ملک',note:'اجاره سالن',recurring:true,createdAt:1});
  add('expenses','s_e2',{date:pm+'/15',amount:2100000,category:'قبوض (آب، برق، گاز)',note:'قبض برق',recurring:false,createdAt:2});
  add('expenses','s_e3',{date:mk+'/01',amount:8000000,category:'اجاره ملک',note:'اجاره سالن',recurring:true,createdAt:3});
  add('expenses','s_e4',{date:mk+'/02',amount:1500000,category:'نظافت و بهداشت',note:'نظافت هفتگی',recurring:true,createdAt:4});
  putMany(w);toast('داده نمونه بارگذاری شد');
}

/* ---------- actions ---------- */
function arm(btn,fn,label){if(btn.classList.contains('armed')){fn();return}btn.dataset.orig=btn.textContent;btn.classList.add('armed');btn.textContent=label||'مطمئنید؟ دوباره بزنید';setTimeout(()=>{if(btn.isConnected&&btn.classList.contains('armed')){btn.classList.remove('armed');btn.textContent=btn.dataset.orig}},4000)}
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-act]');if(!t)return;const a=t.dataset.act,id=t.dataset.id;
  if(a==='closeOverlay'&&e.target!==t)return;
  switch(a){
    case 'closeOverlay':case 'closeModal':closeModal();break;
    case 'newCoach':coachForm();break;
    case 'editCoach':coachForm(id);break;
    case 'openCoach':openCoach(id);break;
    case 'newStudent':studentForm(id);break;
    case 'editStudent':studentForm(t.dataset.cid,id);break;
    case 'history':studentHistory(id);break;
    case 'charge':chargeForm(t.dataset.col,id);break;
    case 'att':attendanceSheet(t.dataset.cid,t.dataset.aid?S.attendance[t.dataset.aid]?S.attendance[t.dataset.aid].date:attDateFromId(t.dataset.aid):t.dataset.date,t.dataset.start,t.dataset.end,t.dataset.aid);break;
    case 'extraSession':extraSessionForm();break;
    case 'dPrev':attDate=shiftDay(attDate,-1);render();break;
    case 'dNext':attDate=shiftDay(attDate,1);render();break;
    case 'dToday':attDate=jToday();render();break;
    case 'delStudent':arm(t,()=>{const s=S.students[id];const cid=t.dataset.cid;del('students',id);toast(`${s.name} حذف شد`);openCoach(cid)},'حذف شاگرد؟ دوباره بزنید');break;
    case 'delCoach':arm(t,()=>{const w=studentsOf(id).map(s=>({col:'students',id:s.id,del:true}));w.push({col:'coaches',id,del:true});putMany(w);closeModal();toast('مربی حذف شد؛ پرداخت‌های قبلی در گزارش مالی می‌مانند')},'حذف مربی و شاگردانش؟ دوباره بزنید');break;
    case 'msg':msgModal(id);break;
    case 'copyMsg':{const ta=$('#msgT');try{await navigator.clipboard.writeText(ta.value);toast('متن کپی شد')}catch(err){ta.focus();ta.select();toast('متن انتخاب شد؛ کپی کنید')}break}
    case 'mPrev':finMonth=shiftMonth(finMonth,-1);render();break;
    case 'mNext':finMonth=shiftMonth(finMonth,1);render();break;
    case 'newIncome':incomeForm();break;
    case 'newExpense':expenseForm();break;
    case 'delTx':arm(t,()=>{del(t.dataset.col,id);toast('حذف شد')});break;
    case 'copyRecurring':{const prev=expensesIn(shiftMonth(finMonth,-1)).filter(x=>x.recurring);const cur=expensesIn(finMonth);const w=[];
      prev.forEach(p=>{if(cur.some(c=>c.category===p.category&&c.note===p.note))return;const day=Math.min(+p.date.slice(8),+finMonth.slice(5)<=6?31:30);const{id:_,...rest}=p;w.push({col:'expenses',id:uid(),data:{...rest,sample:!!p.sample,date:`${finMonth}/${pad(day)}`,createdAt:Date.now()}})});
      putMany(w);toast(w.length?`${n2(w.length)} هزینه ثابت کپی شد`:'هزینه‌های ثابت این ماه قبلاً ثبت شده‌اند');break}
    case 'importExcel':importExcel(t.dataset.cid||null);break;
    case 'template':downloadTemplate();break;
    case 'exportBackup':exportBackup();break;
    case 'exportCoaches':exportCoaches();break;
    case 'loadSample':loadSample();break;
    case 'clearSample':arm(t,()=>{const w=[];COLS.forEach(col=>Object.entries(S[col]).forEach(([k,v])=>{if(v&&v.sample)w.push({col,id:k,del:true})}));putMany(w);toast('داده‌های نمونه پاک شد')},'همه نمونه‌ها پاک شوند؟ دوباره بزنید');break;
    case 'wipeAll':arm(t,()=>{replaceAll({});toast('همه اطلاعات پاک شد')},'همه چیز برای همیشه پاک شود؟ دوباره بزنید');break;
    case 'changePin':showLock('setup',true);break;
    case 'lockNow':lock();break;
    case 'install':if(installEvt){installEvt.prompt();installEvt.userChoice.finally(()=>{installEvt=null;render()})}break;
    case 'applyUpdate':if(waitingSW)waitingSW.postMessage('skipWaiting');else location.reload();break;
  }
});
const attDateFromId=aid=>{const d=String(aid||'').slice(0,8);return `${d.slice(0,4)}/${d.slice(4,6)}/${d.slice(6,8)}`};
let toastT;function toast(m){let el=$('.toast');if(!el){el=document.createElement('div');el.className='toast';el.setAttribute('role','status');document.body.appendChild(el)}el.textContent=m;clearTimeout(toastT);toastT=setTimeout(()=>el.remove(),3000)}

/* ---------- lock ---------- */
let hiddenAt=0,fails=0,lockedUntil=0;
async function hashPin(pin){const data=new TextEncoder().encode((settings.pinSalt||'')+':'+toEn(pin));
  if(window.crypto&&crypto.subtle){const h=await crypto.subtle.digest('SHA-256',data);return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('')}
  let h=5381;for(const b of data)h=((h<<5)+h+b)|0;return 'd'+(h>>>0).toString(16)}
const lockLogo=`<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#2f3180"/><path d="M40 10a23 23 0 1 0 14 34A19 19 0 1 1 40 10z" fill="#f2c14e"/><g fill="#f4f2ff"><rect x="16" y="30" width="30" height="4" rx="2"/><rect x="13" y="24" width="5" height="16" rx="2"/><rect x="44" y="24" width="5" height="16" rx="2"/><rect x="9" y="27" width="4" height="10" rx="1.5"/><rect x="49" y="27" width="4" height="10" rx="1.5"/></g></svg>`;
function showLock(mode,changing){
  const L=$('#lock');L.hidden=false;if(!changing){$('#app').hidden=true;unlocked=false;closeModal()}
  if(mode==='setup'){L.innerHTML=`<form class="panel" id="lockForm">${lockLogo}<h1>جیم مون</h1><div class="small">${changing?'رمز جدید را وارد کنید':'برای ورود به برنامه یک رمز عددی ۴ تا ۸ رقمی انتخاب کنید'}</div>
    <input id="p1" type="password" inputmode="numeric" autocomplete="new-password" maxlength="8" placeholder="رمز" aria-label="رمز">
    <input id="p2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="8" placeholder="تکرار رمز" aria-label="تکرار رمز">
    <div class="err" id="lockErr"></div><button class="go" type="submit">${changing?'ذخیره رمز جدید':'شروع'}</button>${changing?'<button type="button" class="link" id="lockCancel">انصراف</button>':''}
    <div class="small">اطلاعات فقط روی همین دستگاه ذخیره می‌شود.</div></form>`;
    $('#p1').focus();if(changing)$('#lockCancel').onclick=()=>{L.hidden=true;L.innerHTML=''};
    $('#lockForm').onsubmit=async e=>{e.preventDefault();const a=toEn($('#p1').value),b=toEn($('#p2').value);
      if(!/^\d{4,8}$/.test(a)){$('#lockErr').textContent='رمز باید ۴ تا ۸ رقم باشد';return}if(a!==b){$('#lockErr').textContent='دو رمز یکسان نیستند';return}
      settings.pinSalt=uid();settings.pinHash=await hashPin(a);await saveSettings();if(changing){L.hidden=true;L.innerHTML='';toast('رمز تغییر کرد')}else unlock()};
  }else{L.innerHTML=`<form class="panel" id="lockForm">${lockLogo}<h1>جیم مون</h1><div class="small">باشگاه ماه</div>
    <input id="p1" type="password" inputmode="numeric" autocomplete="current-password" maxlength="8" placeholder="رمز ورود" aria-label="رمز ورود">
    <div class="err" id="lockErr"></div><button class="go" type="submit">ورود</button><button type="button" class="link" id="forgot">رمز را فراموش کرده‌ام</button></form>`;
    $('#p1').focus();
    $('#forgot').onclick=()=>{$('#lockErr').innerHTML='بدون رمز فقط می‌توانید همه اطلاعات این دستگاه را پاک کنید و بعد از فایل پشتیبان برگردانید. <button type="button" class="link" id="wipeLock">پاک کردن و شروع دوباره</button>';
      $('#wipeLock').onclick=async ev=>{const b=ev.currentTarget;if(!b.dataset.armed){b.dataset.armed=1;b.textContent='مطمئنید؟ همه اطلاعات پاک می‌شود. دوباره بزنید';return}await replaceAll({});delete settings.pinHash;await saveSettings();showLock('setup')}};
    $('#lockForm').onsubmit=async e=>{e.preventDefault();if(Date.now()<lockedUntil){$('#lockErr').textContent='چند ثانیه صبر کنید و دوباره امتحان کنید';return}
      const h=await hashPin($('#p1').value);if(h===settings.pinHash){fails=0;unlock()}else{fails++;$('#p1').value='';$('#lockErr').textContent='رمز اشتباه است';if(fails>=5){lockedUntil=Date.now()+30000;fails=0;$('#lockErr').textContent='۵ بار اشتباه؛ ۳۰ ثانیه صبر کنید'}}};
  }
}
function unlock(){unlocked=true;const L=$('#lock');L.hidden=true;L.innerHTML='';$('#app').hidden=false;route()}
function lock(){if(!settings.pinHash)return;showLock('enter')}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hiddenAt=Date.now();else if(unlocked&&settings.autoLockMin&&hiddenAt&&Date.now()-hiddenAt>settings.autoLockMin*60000)lock()});

/* ---------- PWA ---------- */
let waitingSW=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;if(view==='settings')render()});
if('serviceWorker' in navigator&&location.protocol!=='file:'){
  navigator.serviceWorker.register('sw.js').then(reg=>{
    const watch=w=>{w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller){waitingSW=w;updateReady=true;render()}})};
    if(reg.waiting&&navigator.serviceWorker.controller){waitingSW=reg.waiting;updateReady=true}
    reg.addEventListener('updatefound',()=>{if(reg.installing)watch(reg.installing)});
  }).catch(()=>{});
  let reloaded=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloaded)return;reloaded=true;location.reload()});
}

/* ---------- boot ---------- */
const VIEWS=['dashboard','attendance','coaches','schedule','finance','settings'];
function route(){const h=location.hash.slice(1);view=VIEWS.includes(h)?h:'dashboard';render();window.scrollTo(0,0)}
window.addEventListener('hashchange',route);
async function boot(){
  try{idb=await idbOpen();await loadAll()}catch(e){idb=null;loadLS()}
  $('#storeLabel').textContent=idb?'ذخیره روی همین دستگاه':'ذخیره موقت مرورگر';
  try{if(navigator.storage&&navigator.storage.persist){persisted=await navigator.storage.persisted();if(!persisted)persisted=await navigator.storage.persist()}}catch(e){}
  migrate();
  try{$('#todayLabel').textContent=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date())}catch(e){$('#todayLabel').textContent=toFa(jToday())}
  showLock(settings.pinHash?'enter':'setup');
}
window.__gm={S,g2j,j2g,parseSheetRows,mapHeader,textToSlots,slotsToText};
boot();
})();
