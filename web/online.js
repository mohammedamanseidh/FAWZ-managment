// ---------- FAWZ online. The phone keeps a copy of the shop, so it opens and records without
// internet. Every change also goes in a waiting list, which is sent to the server in order.
let halt='',busy=false,again=false,stale=false,offline=false,skew=0,timer=0;
const clock=()=>Date.now()+skew;
const OUT={get:()=>{const o=LS.get('fawz-out',null),m=LS.get('fawz-me',null);return o&&m&&o.u===m.uid?o.ops:[]},set:ops=>{const m=LS.get('fawz-me',null);return!!m&&LS.set('fawz-out',{u:m.uid,ops})}};
const call=async(p,b={})=>{let r;const stop=new AbortController(),late=setTimeout(()=>stop.abort(),20000);try{r=await fetch('/api/'+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b),signal:stop.signal});r.j=await r.json()}catch(e){throw{code:'net'}}finally{clearTimeout(late)}const j=r.j;if(!r.ok)throw{code:j.e||'server'};return j};
const WHY={net:'No internet. Try again when you are connected.',wrong:'The phone number or the password is wrong.',wait:'Too many tries. Wait 15 minutes and try again.',blocked:'This account is blocked. Contact FAWZ.',paused:'This shop is paused. Contact FAWZ.',taken:'This number already has an account. Sign in.',link:'This link does not work or was already used. Ask for a new one.',phone:'Write the 9 digits of your phone number.',short:'The password needs 8 letters or more.',name:'Write your name.',shop:'Write the shop name.',many:'A shop can have 50 staff.',code:'That code is not right.',sms:'The SMS could not be sent. Try again in a moment.',three:'You can have 3 shops.',promo:'This promo code does not work.',waiting:'You already sent a payment. FAWZ is checking it.',ref:'This transaction number was already used.',noref:'Write the transaction number.',price:'This plan has no price yet.',open:'You have more shops than this. Close a shop or choose more shops.'};
const why=e=>t(WHY[e&&e.code]||'That did not work. Try again.');
const send=op=>{const l=OUT.get();if(op.op==='banks')l.splice(0,l.length,...l.filter(x=>x.op!=='banks'));l.push(op);if(!OUT.set(l))toast(t('This phone is full. Connect to the internet so the records can be sent.'));clearTimeout(timer);timer=setTimeout(pull,250)};
const later=()=>{clearTimeout(timer);if(net()&&!document.hidden)timer=setTimeout(pull,halt?30000:U.tab==='chat'&&!U.over?3500:9000)};
const typing=()=>{const a=document.activeElement;return a&&a.tagName==='INPUT'&&$('app').contains(a)&&a};
function refresh(){if(document.querySelector('.veil')){stale=true;return}stale=false;const a=typing(),id=a&&a.id,p=a&&a.selectionStart;draw(true);if(id&&$(id)){$(id).focus();try{$(id).setSelectionRange(p,p)}catch(e){}}}
// send what is waiting, then take in what other phones recorded
// a page left open takes the newest FAWZ by itself, when nobody is in the middle of something
const update=v=>{if(!v||v===VER||U.sheet||U.over||typing()||document.querySelector('.veil')||OUT.get().length||U.d&&U.d.ref)return;try{if(sessionStorage['fawz-v']===v)return;sessionStorage['fawz-v']=v}catch(e){return}location.reload()};
async function pull(){if(!net())return;if(busy){again=true;return}busy=true;const ops=OUT.get().slice(0,50),was=offline,me0=sess.id;let changed=false;
  try{const r=await call('sync',{since:S.rev||0,ops});if(!net()||sess.id!==me0)return;
    const wait=OUT.get().slice(ops.length);OUT.set(wait);offline=false;if(halt){halt='';changed=true}skew=Math.abs(r.now-Date.now())>3e4?r.now-Date.now():0;
    const bad=r.bad.map(b=>({...b,op:ops[b.n]})),lost=new Set([...r.gone,...bad.filter(b=>b.op.op==='ev').map(b=>b.op.e.i),...bad.filter(b=>b.op.op==='chat').map(b=>b.op.m.i)]);
    const keepEv=new Set(wait.filter(o=>o.op==='ev').map(o=>o.e.i)),keepChat=new Set(wait.filter(o=>o.op==='chat').map(o=>o.m.i)),drop=new Set(wait.filter(o=>o.op==='void').map(o=>o.i));
    // a copy taken from the start replaces everything except what still waits to be sent
    if(!r.since){S.ev=S.ev.filter(e=>keepEv.has(e.i));S.chat=S.chat.filter(m=>keepChat.has(m.i));const w=new Set(wait.filter(o=>o.op==='good').map(o=>o.k));for(const k in S.goods)if(!w.has(k))delete S.goods[k]}
    r.goods.forEach(g=>{S.goods[g.k]=g.d});
    const had=new Set(S.ev.map(e=>e.i)),news0=S.read.bell||0;const mix=(a,b)=>{const m=new Map(a.map(x=>[x.i,x]));b.forEach(x=>{if(!drop.has(x.i))m.set(x.i,x)});lost.forEach(i=>m.delete(i));return[...m.values()].filter(x=>!lost.has(x.ref)).sort((x,y)=>x.t-y.t)};
    S.ev=mix(S.ev,r.ev);S.chat=mix(S.chat,r.chat).slice(-400);
    const has=new Set(S.ev.filter(e=>e.k==='in').map(e=>e.g));for(const k in S.goods)if(!has.has(k))delete S.goods[k];
    if(!wait.some(o=>['banks','name','shop'].includes(o.op))){const m=JSON.stringify(r.meta);if(m!==JSON.stringify(S.meta)){S.meta=r.meta;const{shop,owner,phone,banks,staff,gone,msgs}=r.meta;Object.assign(S,{shop,owner,phone,banks,staff,gone,msgs,places:r.meta.places,sub:r.meta.sub});changed=true}}
    S.rev=r.rev;S.ready=true;
    if(bad.length&&bad.some(b=>b.op.op==='void')){S.rev=0;again=true}
    if(r.ev.length||r.chat.length||r.goods.length||lost.size||bad.length||!r.since)changed=true;
    save();if(U.over&&U.over.k==='item'&&!S.goods[U.over.v])U.over=null;
    if(changed||stale||was)refresh();
    if(own()&&r.since&&!(U.over&&U.over.k==='bell'))ping(r.ev.filter(e=>e.k==='sale'&&e.by!=='o'&&!had.has(e.i)&&S.goods[e.g]&&e.t>news0));
    if(APP&&APP.mark&&!document.hidden)APP.mark(own()?String(S.rev):'',lang);
    const b=bad.find(x=>x.op.op!=='chat');if(b)toast(refused(b));
    if(wait.length)again=true;else update(r.v);
  }catch(e){if(!net()||sess.id!==me0)return;
    if(e.code==='signin'){gone();return}
    if(e.code==='paused'||e.code==='ended'){if(halt!==e.code){halt=e.code;closeSheet();U.over=null;draw()}}
    else if(e.code){if(!offline){offline=true;refresh()}}else{console.error(e);offline=true}again=false}
  finally{busy=false;if(again){again=false;clearTimeout(timer);timer=setTimeout(pull,50)}else later()}}
const refused=b=>{const e=b.op.e||{},g=S.goods[e.g],n=g?g.n:'';return b.op.op==='void'?t('Later records depend on this one, so it stays.'):b.why==='stock'?t('Not recorded: another phone already took the last of {n}.',{n}):b.why==='cash'?t('Not recorded: the cash was already given.'):b.why==='owes'?t('Not recorded: this payment was already recorded.'):t('One record was not accepted. Check it and record it again.')};
// the session ended on the server: the shop leaves this phone, records not yet sent wait for the same person
function gone(){LS.del(KEY('own'));halt='';S=blank();S.banks=firstBanks();K=books();leave('in');aFail(t('Sign in again.'))}
async function signOut(){closeSheet();await alertsOff();if(OUT.get().length)await pull();if(OUT.get().length&&!halt)return toast(t('Records not sent yet: {n}. Connect to the internet before you sign out.',{n:OUT.get().length}));const ph=p9(account().phone||'');try{await call('signout')}catch(e){if(e.code==='net')return toast(why(e))}
  ['fawz-me','fawz-out',KEY('own')].forEach(LS.del);halt='';mode='own';S=blank();S.banks=firstBanks();K=books();leave('in',{phone:ph})}
// ---------- small screens
const netBar=()=>net()&&offline?`<p class="netbar" role="status">${OUT.get().length?t('No internet. Records waiting: {n}',{n:OUT.get().length}):t('No internet. You can keep working.')}</p>`:'';
const stopped=app=>{if(halt==='ended'){const top=`<header class="top"><span></span><h1>${t('Subscription')}</h1><span></span></header>`,out=btn(t('Sign out'),'out','','alt','out');app.innerHTML=own()?`${top}<main class="main">${subPage()}${out}</main>`:`<main class="main">${empty('lock',t('The subscription has ended'),t('The owner can buy more time in FAWZ. Your records are safe.'),btn(t('Try again'),'retry')+out)}</main>`;return}app.innerHTML=`<main class="main">${empty('lock',t('This shop is paused'),t('Your records are safe. Contact FAWZ to open the shop again.'),btn(t('Try again'),'retry')+btn(t('Sign out'),'out','','alt','out'))}</main>`};
const news=()=>{if(!net())return'';const m=(S.msgs||[]).find(x=>x.id>LS.get('fawz-seen',0));return(S.ready?'':`<p class="note" role="status">${t('Opening your shop…')}</p>`)+(m?`<section class="card news"><div class="row"><span class="ci">${I('chat')}</span><b class="grow">${t('Message from FAWZ')}</b><button type="button" class="ib end" data-a="seen" data-v="${m.id}" aria-label="${t('Close')}">${I('close')}</button></div><p>${E(m.text)}</p></section>`:'')};
// ---------- a notification on the phone when the staff sell and FAWZ is closed
const PUSH=!APP&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;let pushOn=false;
const alertsAre=()=>APP?APP.alerts?APP.alertsOn()?'on':APP.alertsNo&&APP.alertsNo()?'no':'off':'old':!PUSH?/iPhone|iPad/.test(navigator.userAgent)?'ios':'none':Notification.permission==='denied'?'no':pushOn?'on':'off';
function alertCard(){if(!net())return'';const a=alertsAre();if(a==='on')return`<section class="card bellc"><div class="row"><span class="ci">${I('bell')}</span><span class="grow"><b>${t('Notifications are on')}</b><span class="sub">${t('This phone tells you when your staff sell, also when FAWZ is closed.')}</span></span></div></section>`;
  if(a==='none')return'';return`<section class="card bellc">${head('bell',t('Know when your staff sell'),a==='old'?t('Install the newest FAWZ app to get notifications when it is closed.'):a==='ios'?t('On iPhone: tap Share, then Add to Home Screen, and open FAWZ from there.'):a==='no'?t('Notifications are blocked for FAWZ. Allow them in the settings of your phone or browser.'):t('Get a notification on this phone, also when FAWZ is closed.'))}${a==='off'?btn(t('Turn on notifications'),'alerts','','','bell'):a==='old'?`<a class="btn" href="/fawz.apk">${t('Get the new app')}</a>`:''}</section>`}
const b64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function pushStart(){const w=await navigator.serviceWorker.ready;let x=await w.pushManager.getSubscription();if(!x)x=await w.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64((await call('pushkey')).key)});await call('push',{sub:x.toJSON(),lang});pushOn=true}
async function alertsOff(){try{if(APP&&APP.mark)APP.mark('',lang);if(!PUSH)return;const w=await navigator.serviceWorker.getRegistration(),x=w&&await w.pushManager.getSubscription();if(x){await call('push',{off:x.endpoint});await x.unsubscribe()}pushOn=false}catch(e){}}
window.fawzAlerts=()=>{if(APP.mark&&own())APP.mark(String(S.rev),lang);draw(true)}; // the Android app calls this after the question to the owner
A.alerts=async()=>{if(APP)return APP.alerts();try{if(await Notification.requestPermission()!=='granted')return draw(true);await pushStart();draw(true);toast(t('Notifications are on'))}catch(e){console.error(e);toast(e.code?why(e):t('This browser could not turn on notifications.'))}};
const joinLink=c=>location.origin+'/#join/'+c;
async function inviteOnline(d){const n=(d.n||'').trim(),phone=(d.phone||'').trim();if(!n)return fail(t('Write the name.'));if(p9(phone).length!==9)return fail(t('Write the full phone number.'));if(AU.busy)return;AU.busy=true;
  try{const r=await call('invite',{n,phone,sh:d.sh});S.rev=S.rev||0;await fresh();U.d={id:r.id};draw(true);drawSheet()}catch(e){fail(e.code==='taken'?t('This number already has an account.'):why(e))}finally{AU.busy=false}}
async function unstaffOnline(x){try{await call('unstaff',{id:x.id});closeSheet();await fresh();draw(true);toast(t('{n} was removed',{n:x.n}))}catch(e){closeSheet();toast(why(e))}}
const fresh=async()=>{for(let i=0;busy&&i<200;i++)await new Promise(r=>setTimeout(r,50));await pull()};
async function passOnline(d){if((d.pw1||'').length<8)return fail(t('The password needs 8 letters or more.'));if(d.pw1!==d.pw2)return fail(t('The two passwords are not the same.'));try{await call('pass',{cur:d.cur||'',pass:d.pw1});closeSheet();toast(t('Password changed'))}catch(e){fail(e.code==='wrong'?t('The password now is wrong.'):why(e))}}
const tab0=A.tab;
Object.assign(A,{tab:v=>{tab0(v);if(net())pull()},retry:()=>pull(),seen:v=>{LS.set('fawz-seen',+v);draw(true)},share:v=>{const x=S.staff.find(s=>s.id===v);const text=t('Join {s} on FAWZ',{s:S.shop}),url=joinLink(x.code);if(APP)APP.share(text+'\n'+url);else navigator.share({title:'FAWZ',text,url}).catch(()=>{})}});
// ---------- inside the Android app: Back closes what is open first, and only then leaves FAWZ
window.fawzBack=()=>{if($('intro'))$('intro').click();else if($('veil'))closeSheet();else if($('auth')){if(AU.m==='in')return false;aGo('in')}else if(U.over)A.back();else if(U.tab==='chat'&&U.chat)A.talk('');else if(U.tab!=='home')A.tab('home');else return false;return true};
// ---------- signing in
function arrive(r){const old=LS.get('fawz-me',null),out=LS.get('fawz-out',null);if(!old||old.uid!==r.uid)LS.del(KEY('own'));if(out&&out.u!==r.uid)LS.del('fawz-out');LS.set('fawz-me',{id:r.id,uid:r.uid});halt='';mode='';enter('own',r.id)}
async function authOnline(f,m,v){
  if(m==='sent')return aGo('in');
  if(['in','up','forgot','join'].includes(m)){if(['up','join'].includes(m)&&!v('name'))return aFail(t('Write your name.'),'name');if(m==='up'&&!v('shop'))return aFail(t('Write the shop name.'),'shop');if(p9(f.phone).length!==9)return aFail(t('Write the 9 digits of your phone number.'),'phone')}
  if(m==='reset'&&!f.shop0&&!v('shop'))return aFail(t('Write the shop name.'),'shop');
  if(m==='in'&&!f.pass)return aFail(t('Write your password.'),'pass');
  if(['up','join','reset'].includes(m)){if((f.pass||'').length<8)return aFail(t('The password needs 8 letters or more.'),'pass');if(f.pass!==f.pass2)return aFail(t('The two passwords are not the same.'),'pass2')}
  try{
    if(m==='in')return arrive(await call('signin',{phone:f.phone,pass:f.pass}));
    if(m==='up'||m==='join'){if((await askCode()).sms)return aGo('code');return await(m==='up'?signUp():joinUp())}
    if(m==='code')return await(f.link?joinUp():signUp());
    if(m==='forgot')return aGo((await call('forgot',{phone:f.phone})).sms?'check':'sent');
    if(m==='check')return await openLink((await call('check',{phone:f.phone,code:v('code')})).code);
    if(m==='invite')return await openLink(v('link').split('/').pop());
    if(m==='reset')return await joinUp();
  }catch(e){aFail(why(e),{wrong:'pass',taken:'phone',code:'code'}[e.code])}}
const askCode=()=>call('code',{phone:AU.f.phone,kind:AU.f.link?'join':'up',link:AU.f.link||''});
const nm=k=>String(AU.f[k]||'').trim(),signUp=async()=>arrive(await call('signup',{name:nm('name'),shop:nm('shop'),phone:AU.f.phone,pass:AU.f.pass,code:nm('code')}));
const joinUp=async()=>arrive(await call('join',{code:AU.f.link,name:nm('name'),shop:nm('shop'),phone:AU.f.phone,pass:AU.f.pass,sms:nm('code')}));
A.again=async()=>{if(AU.busy)return;AU.busy=true;try{AU.m==='check'?await call('forgot',{phone:AU.f.phone}):await askCode();aFail('');toast(t('A new code is on its way'))}catch(e){aFail(why(e))}finally{AU.busy=false}};

// ---------- subscription. The first month is free. The owner pays by bank, FAWZ confirms, and the staff never pay.
const PLAN={month:['1 month',1],half:['6 months',6],year:['1 year',12]};
const subOf=()=>net()?S.sub:{until:Date.now()+30*DAY-1000,plan:null}; // the sample shop shows a free month
const daysLeft=()=>subOf()?Math.max(0,Math.ceil((subOf().until-clock())/DAY)):0,left=n=>t(n===1?'{n} day left':'{n} days left',{n});
const due=()=>{const n=daysLeft();return net()&&own()&&S.sub&&n<=5?`<button type="button" class="due" data-a="over" data-v="sub"><span class="grow"><b>${S.sub.plan?left(n):t('Free month: {d}',{d:left(n)})}</b><span class="sub">${S.sub.wait?t('Your payment is being checked.'):t('Buy a subscription to keep working.')}</span></span>${I('next',18)}</button>`:''};
const subRow=()=>{const sb=subOf();if(!own()||!sb)return'';const n=daysLeft();return`<button type="button" class="subc" data-a="over" data-v="sub"><span class="grow"><span class="sub">${sb.plan?t('Subscription'):t('Subscription, free month')}</span><b>${left(n)}</b></span><em>${t('Buy')}</em><i style="width:${Math.min(100,n/(sb.plan?PLAN[sb.plan.p][1]*30:30)*100)}%"></i></button>`};
async function subLoad(quiet){try{const x=net()?await call('plans'):{...await call('prices'),...subOf(),pay:[{}],open:2};U.d.info=x;U.d.fail='';if(!U.d.n)U.d.n=String(Math.max(x.open,x.plan&&x.plan.n||1))}catch(e){if(e.code==='signin')return gone();U.d.fail=why(e)}draw(true)}
async function subQuote(){if(!net())return draw(true);const d=U.d,k=d.n+d.plan+(d.promoOk||'');d.q=null;draw(true);try{const q=await call('quote',{n:+d.n,plan:d.plan,promo:d.promoOk||''});if(k!==U.d.n+U.d.plan+(U.d.promoOk||''))return;U.d.q=q;U.d.perr=''}catch(e){if(e.code==='promo'){U.d.promoOk='';U.d.perr=why(e);return subQuote2()}U.d.perr=why(e)}draw(true)}
const subQuote2=async()=>{try{U.d.q=await call('quote',{n:+U.d.n,plan:U.d.plan})}catch(e){U.d.perr=why(e)}draw(true)};
function subPage(){const d=U.d,x=d.info;if(!x){if(!d.asked){d.asked=1;setTimeout(subLoad,0)}return d.fail?empty('warn',d.fail,'',btn(t('Try again'),'subagain')):`<p class="note" role="status">${t('Opening…')}</p>`}
  const n=Math.max(0,Math.ceil((x.until-clock())/DAY)),day=v=>dt(v,{day:'numeric',month:'long',year:'numeric'});
  const top=`<section class="profit subh"><span>${n?x.plan?t('Your subscription'):t('Your free month'):x.plan?t('Your subscription has ended'):t('Your free month has ended')}</span><div class="big">${left(n)}</div><span class="sub">${n?t('Until {d}',{d:day(x.until)})+(x.plan?', '+t(x.plan.n===1?'{n} shop':'{n} shops',{n:x.plan.n}):''):t('Your records are safe. Buy a subscription to open them.')}</span></section>`;
  if(x.wait)return top+`<section class="card">${head('cash',t('We are checking your payment'),t('FAWZ confirms it, then your time is added by itself.'))}<dl class="money"><div><dt>${t(PLAN[x.wait.plan][0])}, ${t(x.wait.n===1?'{n} shop':'{n} shops',{n:x.wait.n})}</dt><dd>${B(x.wait.pay)}</dd></div><div><dt>${t('Transaction number')}</dt><dd>${E(x.wait.ref)}</dd></div></dl>${btn(t('Cancel and write it again'),'unbuy','','alt')}</section>`;
  const price=p=>Number((x.price[p]||{})[d.n])||0,any=Object.keys(PLAN).some(p=>[1,2,3].some(i=>Number((x.price[p]||{})[i])));
  if(!any||!x.pay.length)return top+`<section class="card"><p>${t('Buying opens soon. FAWZ will send you a message.')}</p></section>`;
  const plan=p=>{const v=price(p),o=x.off[p]||0,now=Math.round(v*(100-o)/100),m=PLAN[p][1];return v?`<button type="button" class="plan ${o?'deal':''}" data-a="plan" data-v="${p}" aria-pressed="${d.plan===p}">${o?`<span class="rib">${t('{n}% off',{n:o})}</span>`:''}<b>${t(PLAN[p][0])}</b><span class="end">${o?`<s>${N(v)}</s>`:''}<strong>${N(now)}</strong> ${t('birr')}${m>1?`<span class="sub">${t('{m} a month',{m:B(now/m)})}</span>`:''}</span></button>`:''};
  const q=d.q;return top+(x.refused?`<section class="card warn"><p>${t('Your last payment was not confirmed. Check the transaction number and send it again, or contact FAWZ.')}</p></section>`:'')+`<section class="card">${head('shop',t('How many shops?'),t('The price is for all of them. Your staff do not pay.'))}<div class="seg soft">${[1,2,3].map(i=>`<button type="button" data-a="slots" data-v="${i}" aria-pressed="${d.n===String(i)}" ${i<x.open?'disabled':''}>${t(i===1?'{n} shop':'{n} shops',{n:i})}</button>`).join('')}</div>${x.open>1?`<p class="sub">${t('You have {n} shops open.',{n:x.open})}</p>`:''}</section>
<div class="plans">${Object.keys(PLAN).map(plan).join('')||`<p class="note">${t('This plan has no price yet.')}</p>`}</div>
${!net()?`<section class="card"><p style="margin-bottom:14px">${t('This is the sample shop. You buy in your own account.')}</p>${btn(t('Go to my own shop'),'mode','own')}</section>`:d.plan&&price(d.plan)?`<section class="card"><label class="f" for="promo">${t('Promo code (optional)')}<span class="pr"><input id="promo" autocomplete="off" autocapitalize="characters" maxlength="16" value="${E(d.promo||'')}">${btn(t('Use'),'promo','','alt sm')}</span></label>${d.perr?`<p class="err" role="alert">${d.perr}</p>`:''}
${q?`<div class="sum"><div><span>${t(PLAN[q.plan][0])}, ${t(q.n===1?'{n} shop':'{n} shops',{n:q.n})}</span><b>${B(q.list)}</b></div>${q.off?`<div><span>${t('Discount {n}%',{n:q.off})}</span><b>−${N(q.list-q.sale)}</b></div>`:''}${q.promo?`<div><span>${t('Promo code {c}',{c:E(q.promo.code)})}</span><b>${q.promo.pct?'−'+N(q.sale-q.pay):t('Added')}</b></div>`:''}<div class="t"><span>${t('To pay')}</span><b>${B(q.pay)}</b></div><div><span>${t('Runs until')}</span><b>${day(q.until)}</b></div></div>
<p class="lab">${t('1. Send {m} to one of these accounts',{m:B(q.pay)})}</p>${x.pay.map((a,i)=>`<button type="button" class="payto" data-a="payto" data-v="${i}" aria-pressed="${d.to===String(i)}"><b>${E(a.n)}</b><span>${E(a.no)}</span><span class="sub">${E(a.who)}</span></button>`).join('')}
<label class="f" for="ref" style="margin-top:14px">${t('2. Write the transaction number of your payment')}<input id="ref" autocomplete="off" maxlength="40" value="${E(d.ref||'')}"></label><p class="err" role="alert" id="err">${d.berr||''}</p>${btn(t('I have paid'),'buy')}`:''}</section>`:''}`}
Object.assign(A,{subagain:()=>{U.d.asked=0;U.d.fail='';draw(true)},slots:v=>{U.d.n=v;U.d.plan?subQuote():draw(true)},plan:v=>{U.d.plan=v;subQuote()},promo:()=>{U.d.promoOk=(U.d.promo||'').trim();U.d.perr='';subQuote()},payto:v=>{U.d.to=v;U.d.berr='';draw(true)},
  buy:async()=>{const d=U.d,a=d.info.pay[d.to],bad=s=>{d.berr=s;draw(true)};if(!a)return bad(t('Choose the account you paid to.'));if(!(d.ref||'').trim())return bad(t('Write the transaction number.'));if(AU.busy)return;AU.busy=true;try{await call('buy',{n:+d.n,plan:d.plan,promo:d.promoOk||'',bank:a.n+' '+a.no,ref:d.ref});U.d={};await subLoad();pull();const m=document.querySelector('.over .main')||document.querySelector('.main');if(m)m.scrollTop=0}catch(e){bad(why(e))}finally{AU.busy=false}},
  unbuy:async()=>{try{await call('unbuy');U.d={};await subLoad();pull()}catch(e){toast(why(e))}}});
async function openLink(code){const r=await call('link',{code});AU.f={link:code,shop:r.shop,shop0:r.shop,name:r.name,phone:p9(r.phone)};aGo(r.kind)}
async function readLink(){if(location.hash==='#bell'){history.replaceState(null,'',location.pathname);if(net()&&own()){closeSheet();A.bell()}return}if(location.hash==='#start'){history.replaceState(null,'',location.pathname);if(!sess){aGo('up')}return}const h=location.hash.match(/^#(join|new-password)\/([a-z0-9]+)$/);if(!h)return;history.replaceState(null,'',location.pathname);
  if(net()&&OUT.get().length){await fresh();if(OUT.get().length)return toast(t('Some records are not sent yet. Connect to the internet, then open the link again.'))}
  if(sess)leave('in');AU.m='invite';drawAuth();openLink(h[2]).catch(e=>{aGo('in');aFail(why(e))})}
function begin(){
  readLink();addEventListener('hashchange',readLink);
  if(net())pull();
  if(PUSH&&Notification.permission==='granted'&&net()&&own())pushStart().catch(()=>{});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)pull()});addEventListener('online',()=>pull());
  if('serviceWorker'in navigator)navigator.serviceWorker.register(APP?'/sw.js?a=1':'/sw.js').catch(()=>{})}

// Older Android web views (before 84) ignore the space between things in a row, so icons touch their text. Give them the same space as margins.
(()=>{const d=document.createElement('div');d.style.cssText='display:flex;flex-direction:column;row-gap:1px;position:absolute';d.append(document.createElement('i'),document.createElement('i'));document.body.append(d);const ok=d.scrollHeight===1;d.remove();if(ok)return;
  const sh=[...document.styleSheets].find(s=>{try{return[...s.cssRules].some(r=>r.selectorText==='.btn')}catch(e){return false}});if(!sh)return;const out=[];
  for(const r of sh.cssRules){const g=r.style&&(r.style.gap||'').split(' ')[0];if(!g||r.style.display==='grid')continue;const col=r.style.flexDirection==='column';
    for(const s of r.selectorText.split(','))out.push(`${s}>*+*{margin-${col?'top':'left'}:${g}}`,...(col?[]:[`${s}>svg:only-child{margin:0 ${g}}`]))}
  out.reverse().forEach(x=>sh.insertRule(x,0))})();
