// ---------- FAWZ online. The phone keeps a copy of the shop, so it opens and records without
// internet. Every change also goes in a waiting list, which is sent to the server in order.
let halt='',busy=false,again=false,stale=false,offline=false,skew=0,timer=0;
const clock=()=>Date.now()+skew;
const OUT={get:()=>{const o=LS.get('fawz-out',null),m=LS.get('fawz-me',null);return o&&m&&o.u===m.uid?o.ops:[]},set:ops=>{const m=LS.get('fawz-me',null);return!!m&&LS.set('fawz-out',{u:m.uid,ops})}};
const call=async(p,b={})=>{let r;const stop=new AbortController(),late=setTimeout(()=>stop.abort(),20000);try{r=await fetch('/api/'+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b),signal:stop.signal});r.j=await r.json()}catch(e){throw{code:'net'}}finally{clearTimeout(late)}const j=r.j;if(!r.ok)throw{code:j.e||'server'};return j};
const WHY={net:'No internet. Try again when you are connected.',wrong:'The phone number or the password is wrong.',wait:'Too many tries. Wait 15 minutes and try again.',blocked:'This account is blocked. Contact FAWZ.',paused:'This shop is paused. Contact FAWZ.',taken:'This number already has an account. Sign in.',link:'This link does not work or was already used. Ask for a new one.',phone:'Write the 9 digits of your phone number.',short:'The password needs 8 letters or more.',name:'Write your name.',shop:'Write the shop name.',many:'A shop can have 50 staff.'};
const why=e=>t(WHY[e&&e.code]||'That did not work. Try again.');
const send=op=>{const l=OUT.get();if(op.op==='banks')l.splice(0,l.length,...l.filter(x=>x.op!=='banks'));l.push(op);if(!OUT.set(l))toast(t('This phone is full. Connect to the internet so the records can be sent.'));clearTimeout(timer);timer=setTimeout(pull,250)};
const later=()=>{clearTimeout(timer);if(net()&&!document.hidden)timer=setTimeout(pull,halt?30000:U.tab==='chat'&&!U.over?3500:9000)};
const typing=()=>{const a=document.activeElement;return a&&a.tagName==='INPUT'&&$('app').contains(a)&&a};
function refresh(){if(document.querySelector('.veil')){stale=true;return}stale=false;const a=typing(),id=a&&a.id,p=a&&a.selectionStart;draw(true);if(id&&$(id)){$(id).focus();try{$(id).setSelectionRange(p,p)}catch(e){}}}
// send what is waiting, then take in what other phones recorded
async function pull(){if(!net())return;if(busy){again=true;return}busy=true;const ops=OUT.get().slice(0,50),was=offline,me0=sess.id;let changed=false;
  try{const r=await call('sync',{since:S.rev||0,ops});if(!net()||sess.id!==me0)return;
    const wait=OUT.get().slice(ops.length);OUT.set(wait);offline=false;if(halt){halt='';changed=true}skew=Math.abs(r.now-Date.now())>3e4?r.now-Date.now():0;
    const bad=r.bad.map(b=>({...b,op:ops[b.n]})),lost=new Set([...r.gone,...bad.filter(b=>b.op.op==='ev').map(b=>b.op.e.i),...bad.filter(b=>b.op.op==='chat').map(b=>b.op.m.i)]);
    const keepEv=new Set(wait.filter(o=>o.op==='ev').map(o=>o.e.i)),keepChat=new Set(wait.filter(o=>o.op==='chat').map(o=>o.m.i)),drop=new Set(wait.filter(o=>o.op==='void').map(o=>o.i));
    // a copy taken from the start replaces everything except what still waits to be sent
    if(!r.since){S.ev=S.ev.filter(e=>keepEv.has(e.i));S.chat=S.chat.filter(m=>keepChat.has(m.i));const w=new Set(wait.filter(o=>o.op==='good').map(o=>o.k));for(const k in S.goods)if(!w.has(k))delete S.goods[k]}
    r.goods.forEach(g=>{S.goods[g.k]=g.d});
    const mix=(a,b)=>{const m=new Map(a.map(x=>[x.i,x]));b.forEach(x=>{if(!drop.has(x.i))m.set(x.i,x)});lost.forEach(i=>m.delete(i));return[...m.values()].filter(x=>!lost.has(x.ref)).sort((x,y)=>x.t-y.t)};
    S.ev=mix(S.ev,r.ev);S.chat=mix(S.chat,r.chat).slice(-400);
    const has=new Set(S.ev.filter(e=>e.k==='in').map(e=>e.g));for(const k in S.goods)if(!has.has(k))delete S.goods[k];
    if(!wait.some(o=>['banks','name','shop'].includes(o.op))){const m=JSON.stringify(r.meta);if(m!==JSON.stringify(S.meta)){S.meta=r.meta;const{shop,owner,phone,banks,staff,gone,msgs}=r.meta;Object.assign(S,{shop,owner,phone,banks,staff,gone,msgs});changed=true}}
    S.rev=r.rev;S.ready=true;
    if(bad.length&&bad.some(b=>b.op.op==='void')){S.rev=0;again=true}
    if(r.ev.length||r.chat.length||r.goods.length||lost.size||bad.length||!r.since)changed=true;
    save();if(U.over&&U.over.k==='item'&&!S.goods[U.over.v])U.over=null;
    if(changed||stale||was)refresh();
    const b=bad.find(x=>x.op.op!=='chat');if(b)toast(refused(b));
    if(wait.length)again=true;
  }catch(e){if(!net()||sess.id!==me0)return;
    if(e.code==='signin'){gone();return}
    if(e.code==='paused'){if(!halt){halt='paused';closeSheet();draw()}}
    else if(e.code){if(!offline){offline=true;refresh()}}else{console.error(e);offline=true}again=false}
  finally{busy=false;if(again){again=false;clearTimeout(timer);timer=setTimeout(pull,50)}else later()}}
const refused=b=>{const e=b.op.e||{},g=S.goods[e.g],n=g?g.n:'';return b.op.op==='void'?t('Later records depend on this one, so it stays.'):b.why==='stock'?t('Not recorded: another phone already took the last of {n}.',{n}):b.why==='cash'?t('Not recorded: the cash was already given.'):b.why==='owes'?t('Not recorded: this payment was already recorded.'):t('One record was not accepted. Check it and record it again.')};
// the session ended on the server: the shop leaves this phone, records not yet sent wait for the same person
function gone(){LS.del(KEY('own'));halt='';S=blank();S.banks=firstBanks();K=books();leave('in');aFail(t('Sign in again.'))}
async function signOut(){closeSheet();if(OUT.get().length)await pull();if(OUT.get().length&&!halt)return toast(t('Records not sent yet: {n}. Connect to the internet before you sign out.',{n:OUT.get().length}));const ph=p9(account().phone||'');try{await call('signout')}catch(e){if(e.code==='net')return toast(why(e))}
  ['fawz-me','fawz-out',KEY('own')].forEach(LS.del);halt='';mode='own';S=blank();S.banks=firstBanks();K=books();leave('in',{phone:ph})}
// ---------- small screens
const netBar=()=>net()&&offline?`<p class="netbar" role="status">${OUT.get().length?t('No internet. Records waiting: {n}',{n:OUT.get().length}):t('No internet. You can keep working.')}</p>`:'';
const stopped=app=>{app.innerHTML=`<main class="main">${empty('lock',t('This shop is paused'),t('Your records are safe. Contact FAWZ to open the shop again.'),btn(t('Try again'),'retry')+btn(t('Sign out'),'out','','alt','out'))}</main>`};
const news=()=>{if(!net())return'';const m=(S.msgs||[]).find(x=>x.id>LS.get('fawz-seen',0));return(S.ready?'':`<p class="note" role="status">${t('Opening your shop…')}</p>`)+(m?`<section class="card news"><div class="row"><span class="ci">${I('chat')}</span><b class="grow">${t('Message from FAWZ')}</b><button type="button" class="ib end" data-a="seen" data-v="${m.id}" aria-label="${t('Close')}">${I('close')}</button></div><p>${E(m.text)}</p></section>`:'')};
const joinLink=c=>location.origin+'/#join/'+c;
async function inviteOnline(d){const n=(d.n||'').trim(),phone=(d.phone||'').trim();if(!n)return fail(t('Write the name.'));if(p9(phone).length!==9)return fail(t('Write the full phone number.'));if(AU.busy)return;AU.busy=true;
  try{const r=await call('invite',{n,phone});S.rev=S.rev||0;await fresh();U.d={id:r.id};draw(true);drawSheet()}catch(e){fail(e.code==='taken'?t('This number already has an account.'):why(e))}finally{AU.busy=false}}
async function unstaffOnline(x){try{await call('unstaff',{id:x.id});closeSheet();await fresh();draw(true);toast(t('{n} was removed',{n:x.n}))}catch(e){closeSheet();toast(why(e))}}
const fresh=async()=>{for(let i=0;busy&&i<200;i++)await new Promise(r=>setTimeout(r,50));await pull()};
async function passOnline(d){if((d.pw1||'').length<8)return fail(t('The password needs 8 letters or more.'));if(d.pw1!==d.pw2)return fail(t('The two passwords are not the same.'));try{await call('pass',{cur:d.cur||'',pass:d.pw1});closeSheet();toast(t('Password changed'))}catch(e){fail(e.code==='wrong'?t('The password now is wrong.'):why(e))}}
const tab0=A.tab;
Object.assign(A,{tab:v=>{tab0(v);if(net())pull()},retry:()=>pull(),seen:v=>{LS.set('fawz-seen',+v);draw(true)},share:v=>{const x=S.staff.find(s=>s.id===v);const text=t('Join {s} on FAWZ',{s:S.shop}),url=joinLink(x.code);if(APP)APP.share(text+'\n'+url);else navigator.share({title:'FAWZ',text,url}).catch(()=>{})}});
// ---------- inside the Android app: Back closes what is open first, and only then leaves FAWZ
window.fawzBack=()=>{if($('intro'))$('intro').click();else if($('veil'))closeSheet();else if($('auth')){if(AU.m==='in')return false;aGo('in')}else if(U.over)A.back();else if(U.tab!=='home')A.tab('home');else return false;return true};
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
    if(m==='up')return arrive(await call('signup',{name:v('name'),shop:v('shop'),phone:f.phone,pass:f.pass}));
    if(m==='forgot'){await call('forgot',{phone:f.phone});return aGo('sent')}
    if(m==='invite')return await openLink(v('link').split('/').pop());
    if(m==='join'||m==='reset')return arrive(await call('join',{code:f.link,name:v('name'),shop:v('shop'),phone:f.phone,pass:f.pass}));
  }catch(e){aFail(why(e),{wrong:'pass',taken:'phone'}[e.code])}}
async function openLink(code){const r=await call('link',{code});AU.f={link:code,shop:r.shop,shop0:r.shop,name:r.name,phone:p9(r.phone)};aGo(r.kind)}
async function readLink(){const h=location.hash.match(/^#(join|new-password)\/([a-z0-9]+)$/);if(!h)return;history.replaceState(null,'',location.pathname);
  if(net()&&OUT.get().length){await fresh();if(OUT.get().length)return toast(t('Some records are not sent yet. Connect to the internet, then open the link again.'))}
  if(sess)leave('in');AU.m='invite';drawAuth();openLink(h[2]).catch(e=>{aGo('in');aFail(why(e))})}
function begin(){
  readLink();addEventListener('hashchange',readLink);
  if(net())pull();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)pull()});addEventListener('online',()=>pull());
  if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})}

// Older Android web views (before 84) ignore the space between things in a row, so icons touch their text. Give them the same space as margins.
(()=>{const d=document.createElement('div');d.style.cssText='display:flex;flex-direction:column;row-gap:1px;position:absolute';d.append(document.createElement('i'),document.createElement('i'));document.body.append(d);const ok=d.scrollHeight===1;d.remove();if(ok)return;
  const sh=[...document.styleSheets].find(s=>{try{return[...s.cssRules].some(r=>r.selectorText==='.btn')}catch(e){return false}});if(!sh)return;const out=[];
  for(const r of sh.cssRules){const g=r.style&&(r.style.gap||'').split(' ')[0];if(!g||r.style.display==='grid')continue;const col=r.style.flexDirection==='column';
    for(const s of r.selectorText.split(','))out.push(`${s}>*+*{margin-${col?'top':'left'}:${g}}`,...(col?[]:[`${s}>svg:only-child{margin:0 ${g}}`]))}
  out.reverse().forEach(x=>sh.insertRule(x,0))})();
