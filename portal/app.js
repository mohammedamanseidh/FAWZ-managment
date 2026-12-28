// The portal of the person who runs FAWZ, on the real accounts. Subscription is not switched on yet.
const $=i=>document.getElementById(i),DAY=864e5;
const E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const dt=x=>new Date(x).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
const ago=t=>{if(!t)return'Never';const m=Math.max(0,Math.round((Date.now()-t)/6e4));return m<60?(m||1)+' min ago':m<1440?Math.round(m/60)+' h ago':m<2880?'Yesterday':Math.round(m/1440)+' days ago'};
const p9=v=>{let d=String(v||'').replace(/\D/g,'');if(d.length>9&&d.startsWith('251'))d=d.slice(3);return d.replace(/^0/,'')};
const ph=v=>{const d=p9(v);return'+251 '+d.slice(0,3)+' '+d.slice(3,6)+' '+d.slice(6)};
let D=null,U={find:'',filt:'all',ufilt:'all',shop:null,m:null,d:{}},busy=false,code='';
const call=async(p,b={})=>{let r,j;try{r=await fetch('/admin/'+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});j=await r.json()}catch(e){throw{code:'net'}}if(!r.ok)throw{code:j.e};return j};
const WHY={net:'No internet. Try again.',wrong:'The password is wrong.',wait:'Too many tries. Wait 15 minutes and try again.',link:'This setup link was already used. Sign in with your password.',short:'The password needs 8 letters or more.',taken:'This number already has an account.',phone:'Write the 9 digits of the phone number.',shop:'Write the shop name.',name:'Write the owner’s name.',invite:'This person has not joined yet. The owner can send the invitation link again.',gone:'This account is no longer there.'},why=e=>WHY[e&&e.code]||'That did not work. Try again.';

const live=s=>!s.off&&s.last>Date.now()-DAY,shop=id=>D.shops.find(s=>s.id===id),all=s=>[s.owner,...s.staff].filter(Boolean);
const users=()=>D.shops.flatMap(s=>all(s).map(p=>({...p,s}))),person=id=>users().find(p=>p.id===id);
const role=p=>p.role==='o'?'Owner':'Staff',av=n=>`<span class="av">${E([...n][0])}</span>`;
const pill=s=>s.off?'<span class="pill paused">Paused</span>':live(s)?'<span class="pill active">Used today</span>':s.last?'<span class="pill trial">Quiet</span>':'<span class="pill paused">Not opened</span>';
const kind=s=>s.off?'off':live(s)?'live':'quiet';
const btn=(l,a,v='',c='',i='')=>`<button type="button" class="btn ${c}" data-a="${a}" data-v="${E(v)}">${i?I(i,19):''}<span>${l}</span></button>`;
const seg=(k,l)=>`<div class="seg" role="group">${l.map(([v,t])=>`<button type="button" data-a="set" data-v="${k}:${v}" aria-pressed="${U[k]===v}">${t}</button>`).join('')}</div>`;
const search=p=>`<label class="search">${I('search')}<input id="find" type="search" aria-label="${p}" placeholder="${p}" value="${E(U.find)}" autocomplete="off"></label>`;
const hit=(...a)=>{const f=U.find.trim().toLowerCase(),n=p9(f);return!f||a.some(x=>String(x).toLowerCase().includes(f))||(/^[\d+ ]+$/.test(f)&&n&&a.some(x=>p9(x).includes(n)))};
const none=s=>`<p class="none">${s}</p>`;
const man=(p,s)=>`<div class="li"><${s?`button type="button" data-a="open" data-v="${s.id}"`:'span'} class="who">${av(p.n)}<span><b>${E(p.n)}</b><span class="sub">${role(p)}${s?', '+E(s.name):''}${p.ok?'':', not joined yet'}</span><span class="sub">${ph(p.phone)}</span></span></${s?'button':'span'}>${p.off?'<span class="pill ended">Blocked</span>':''}<span class="acts">${p.ok||p.role==='o'?btn('New password','reset',p.id,'alt sm','lock'):''}${btn(p.off?'Unblock':'Block','block',p.id,p.off?'sm':'red sm')}</span></div>`;
const V={
overview(){const n=f=>D.shops.filter(f).length,week=Date.now()-7*DAY,tile=(l,v,s)=>`<button type="button" class="tile" data-a="go" data-v="${s}"><span class="sub">${l}</span><strong>${v}</strong></button>`,asks=D.asks.map(a=>({...a,p:person(a.id)})).filter(a=>a.p),quiet=D.shops.filter(s=>!s.off&&!live(s));
  return`<div class="tiles">${tile('Shops',D.shops.length,'all')+tile('Used today',n(live),'live')+tile('New this week',n(s=>s.joined>week),'all')+tile('Paused',n(s=>s.off),'off')}</div>
<div class="cols"><section class="card"><h2>Asked for a new password</h2>${asks.map(({p,t})=>`<div class="li"><button type="button" class="who" data-a="open" data-v="${p.s.id}">${av(p.n)}<span><b>${E(p.n)}</b><span class="sub">${role(p)}, ${E(p.s.name)}</span><span class="sub">${ph(p.phone)}, ${ago(t)}</span></span></button>${btn('Make the link','reset',p.id,'sm','lock')}</div>`).join('')||none('Nobody is waiting.')}</section>
<section class="card"><h2>Not used today</h2>${quiet.slice(0,8).map(s=>`<div class="li"><button type="button" class="who" data-a="open" data-v="${s.id}">${av(s.name)}<span><b>${E(s.name)}</b><span class="sub">Last used: ${ago(s.last)}</span></span></button>${btn('Message','msg',s.id,'alt sm','chat')}</div>`).join('')||none(D.shops.length?'Every shop used FAWZ today.':'No shop yet. Send the FAWZ link to your first shop owner.')}</section></div>
<section class="card"><h2>Activity</h2>${D.log.slice(0,8).map(x=>`<div class="li log"><span>${E(x.s)}</span><span class="sub">${ago(x.t)}</span></div>`).join('')||none('Nothing yet.')}</section>`},
shops(){const l=D.shops.filter(s=>(U.filt==='all'||kind(s)===U.filt)&&hit(s.name,...all(s).flatMap(p=>[p.n,p.phone]))).sort((a,b)=>(b.last||0)-(a.last||0)),c=k=>D.shops.filter(s=>kind(s)===k).length;
  return`<div class="bar">${search('Search shop, owner or phone')}${btn('Add a shop owner','add','','','plus')}</div>${seg('filt',[['all','All '+D.shops.length],['live','Used today '+c('live')],['quiet','Quiet '+c('quiet')],['off','Paused '+c('off')]])}
<section class="card table"><div class="th"><span>Shop</span><span>Status</span><span>Joined</span><span>Users</span><span>Last used</span></div>${l.map(s=>`<button type="button" class="tr" data-a="open" data-v="${s.id}"><span class="who">${av(s.name)}<span><b>${E(s.name)}</b><span class="sub">${E(s.owner?s.owner.n:'')}</span></span></span><span>${pill(s)}</span><span>${dt(s.joined)}</span><span class="us">${all(s).length}<em> users</em></span><span class="sub">${ago(s.last)}</span></button>`).join('')||none('No shop found.')}</section>`},
users(){const a=users(),l=a.filter(p=>(U.ufilt==='all'||(U.ufilt==='off'?p.off:p.role===U.ufilt))&&hit(p.n,p.phone,p.s.name)).sort((x,y)=>x.n.localeCompare(y.n)),c=f=>a.filter(f).length;
  return`<div class="bar">${search('Search name, phone or shop')}</div>${seg('ufilt',[['all','All '+a.length],['o','Owners '+c(p=>p.role==='o')],['s','Staff '+c(p=>p.role==='s')],['off','Blocked '+c(p=>p.off)]])}<section class="card">${l.map(p=>man(p,p.s)).join('')||none('No user found.')}</section>`},
messages(){return`<div class="bar"><p class="sub">Shops see your message when they open FAWZ.</p>${btn('Write a message','msg','','','chat')}</div><section class="card">${D.msgs.map(m=>`<div class="li"><span class="grow"><b>${E(m.to?(shop(m.to)||{name:'Shop'}).name:'All shops')}</b><span class="sub">${ago(m.t)}</span><p>${E(m.text)}</p></span>${btn('Delete','unmsg',m.id,'red sm')}</div>`).join('')||none('No message yet.')}</section>`}
};
function detail(s){const row=(l,v)=>`<div><dt>${l}</dt><dd>${v}</dd></div>`;
  return`<div class="veil" id="side"><aside role="dialog" aria-modal="true" aria-label="${E(s.name)}"><div class="top"><button type="button" class="ib" data-a="close" aria-label="Close">${I('close')}</button><h2 tabindex="-1">${E(s.name)}</h2>${pill(s)}</div>
<dl>${row('Joined',dt(s.joined))+row('Last used',ago(s.last))+row('Records made',s.records.toLocaleString('en'))}</dl>
<div class="grid2">${btn('Message','msg',s.id,'alt','chat')}${btn(s.off?'Open again':'Pause shop','pause',s.id,s.off?'':'red',s.off?'shop':'lock')}</div>
<h3>Users</h3>${all(s).map(p=>man(p)).join('')}
<p class="sub foot">You see the account here. The shop’s sales and profit stay private to its owner.</p></aside></div>`}
const F=(id,l,o='')=>`<label class="f" for="${id}">${l}<input id="${id}" autocomplete="off" value="${E(U.d[id]??'')}" ${o}></label>`;
const url=c=>location.origin+'/#new-password/'+c;
const M={
add(){return['Add a shop owner','<p>The owner writes the shop name when they open your link.</p>'+F('own','Owner’s name','maxlength="40"')+F('phone','Owner’s phone number','type="tel"'),'Make the link']},
msg(){return['Write a message',`<label class="f" for="to">To<select id="to">${[['all','All shops'],...D.shops.map(s=>[s.id,s.name]).sort((a,b)=>a[1].localeCompare(b[1]))].map(([v,x])=>`<option value="${E(v)}" ${U.d.to===v?'selected':''}>${E(x)}</option>`).join('')}</select></label><label class="f" for="text">Message<textarea id="text" rows="4" maxlength="400">${E(U.d.text||'')}</textarea></label>`,'Send']},
link(){const p=person(U.d.id);return[p.ok?'New password link':'Link for '+E(p.n),`<p>Send this link to ${E(p.n)}, ${ph(p.phone)}. ${p.ok?'It opens a page to choose a new password.':'They write the shop name and choose a password.'} It works once, for 3 days.</p><p class="link">${E(url(U.d.code))}</p>${btn('Copy the link','copy',U.d.code)}`]},
block(){const p=person(U.d.id);return['Block '+E(p.n)+'?',`<p>${p.role==='o'?`The owner of ${E(p.s.name)} will not be able to sign in. The staff can still work.`:`This person will not be able to sign in to ${E(p.s.name)}.`}</p>`,'Block','red']},
pause(){const s=shop(U.d.id);return['Pause '+E(s.name)+'?','<p>The owner and staff will not be able to use FAWZ until you open the shop again. Nothing is deleted.</p>','Pause the shop','red']}
};
function modal(){const[h,b,ok,c]=M[U.m]();return`<div class="veil mid" id="modal"><form id="fM" role="dialog" aria-modal="true" aria-label="${h}" novalidate><div class="top"><h2 tabindex="-1">${h}</h2><button type="button" class="ib" data-a="cancel" aria-label="Close">${I('close')}</button></div>${b}<p class="err" role="alert" id="err"></p>${ok?`<button class="btn ${c||''}">${ok}</button>`:''}</form></div>`}
const load=async()=>{D=await call('state');D.shops.forEach(s=>{s.name=s.name||'No shop name yet'});if(U.shop&&!shop(U.shop))U.shop=null};
// every change: ask the server, read the accounts again, say what happened
async function act(p,b,s){if(busy)return;busy=true;try{const r=await call(p,b);await load();U.m=null;U.d={};if(r.code){U.m='link';U.d={id:r.id||b.id,code:r.code}}draw();if(s)toast(s)}catch(e){if(e.code==='signin'){D=null;return gate()}const x=$('err');x?x.textContent=why(e):toast(why(e))}finally{busy=false}}
function submit(){const d=U.d,v=k=>(d[k]||'').trim();
  if(U.m==='add')return act('add',{own:v('own'),phone:d.phone||''},`${v('own')} was added`);
  if(U.m==='msg'){if(!v('text'))return $('err').textContent='Write the message.';return act('msg',{to:d.to,text:v('text')},'Message sent')}
  if(U.m==='block')return act('block',{id:d.id,off:true},person(d.id).n+' was blocked');
  if(U.m==='pause')return act('pause',{id:d.id,off:true},shop(d.id).name+' was paused')}

// ---------- signing in
function gate(m){const c=!!code;$('app').innerHTML=`<div class="gate"><form id="fG" class="card" novalidate>${MARK}<p class="pn">Portal</p><h1>${c?'Choose your password':'Sign in'}</h1><label class="f" for="g1">${c?'Password, 8 letters or more':'Password'}<input id="g1" type="password" autocomplete="${c?'new-password':'current-password'}"></label>${c?'<label class="f" for="g2">Write the password again<input id="g2" type="password" autocomplete="new-password"></label>':''}<p class="err" role="alert" id="gerr">${m||''}</p><button class="btn">${c?'Save and open the portal':'Sign in'}</button></form></div>`;$('g1').focus()}
async function enter(){const p=$('g1').value,bad=s=>{$('gerr').textContent=s};if(busy)return;if(code){if(p.length<8)return bad(WHY.short);if(p!==$('g2').value)return bad('The two passwords are not the same.')}else if(!p)return bad('Write your password.');busy=true;
  try{await call(code?'setup':'signin',{code,pass:p});code='';await load();draw()}catch(e){if(e.code==='link'){code='';gate(why(e))}else bad(why(e))}finally{busy=false}}

// ---------- frame
const T={overview:['Overview','home'],shops:['Shops','shop'],users:['Users','user'],messages:['Messages','chat']},view=()=>T[location.hash.slice(1)]?location.hash.slice(1):'overview';
let cur='';
function draw(){if(!D)return;const v=view(),w=D.asks.length,main=$('main'),y=cur===v&&main?main.scrollTop:0,sy=$('side')?$('side').firstElementChild.scrollTop:0,had=!!$('side'),hm=$('modal')&&$('modal').dataset.k===U.m;cur=v;
  $('app').innerHTML=`<nav aria-label="Main">${MARK}<p class="pn">Portal</p>${Object.entries(T).map(([k,[l,i]])=>`<a href="#${k}" ${k===v?'aria-current="page"':''}>${I(i,23)}<span>${l}</span>${k==='overview'&&w?`<em>${w}</em>`:''}</a>`).join('')}</nav><main id="main"><header><h1>${T[v][0]}</h1><span class="smp">${btn('Sign out','out','','alt sm','out')}</span></header>${V[v]()}</main>${U.shop&&shop(U.shop)?detail(shop(U.shop)):''}${U.m?modal():''}`;
  $('main').scrollTop=y;const s=$('side'),m=$('modal');if(s){if(had){s.classList.add('still');s.firstElementChild.scrollTop=sy}else s.querySelector('h2').focus()}if(m){m.dataset.k=U.m;if(hm)m.classList.add('still');else m.querySelector('h2').focus()}
  document.querySelectorAll('#app>nav,#app>main').forEach(e=>e.inert=!!(s||m));if(s)s.inert=!!m}
let tt;function toast(s){let e=$('toast');if(e)e.remove();e=document.createElement('div');e.id='toast';e.setAttribute('role','status');e.innerHTML=`<span>${E(s)}</span>`;document.body.append(e);clearTimeout(tt);tt=setTimeout(()=>e.remove(),4000)}
const form=(m,d)=>{const x=$('toast');if(x)x.remove();U.m=m;U.d=d;draw()};
const A={
  open:v=>{U.shop=v;draw()},close:()=>{U.shop=null;draw()},cancel:()=>{U.m=null;U.d={};draw()},go:v=>{U.filt=v;U.find='';location.hash='shops'},set:v=>{const[k,x]=v.split(':');U[k]=x;draw()},
  add:()=>form('add',{}),msg:v=>form('msg',{to:v||'all'}),unmsg:v=>act('unmsg',{id:v},'Message deleted'),reset:v=>act('reset',{id:v}),
  block:v=>{const p=person(v);p.off?act('block',{id:v,off:false},p.n+' was unblocked'):form('block',{id:v})},pause:v=>{const s=shop(v);s.off?act('pause',{id:v,off:false},s.name+' is open again'):form('pause',{id:v})},
  copy:v=>navigator.clipboard.writeText(url(v)).then(()=>toast('Link copied'),()=>toast('Could not copy. Select the link and copy it.')),
  out:async()=>{await call('signout').catch(()=>{});D=null;gate()}
};
document.addEventListener('click',e=>{if(e.target.id==='side')return A.close();if(e.target.id==='modal')return A.cancel();const b=e.target.closest('[data-a]');if(b)A[b.dataset.a](b.dataset.v)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&D)U.m?A.cancel():U.shop&&A.close()});
document.addEventListener('input',e=>{const i=e.target.id;if(i==='g1'||i==='g2'){$('gerr').textContent='';return}if(i==='find'){U.find=e.target.value;const p=e.target.selectionStart;draw();const f=$('find');f.focus();try{f.setSelectionRange(p,p)}catch(x){}return}U.d[i]=e.target.value;if($('err'))$('err').textContent=''});
document.addEventListener('submit',e=>{e.preventDefault();e.target.id==='fG'?enter():submit()});
addEventListener('hashchange',()=>{U.shop=null;U.m=null;U.d={};U.find='';draw()});
const quiet=async()=>{if(D&&!busy&&!U.m&&!document.hidden&&(document.activeElement||{}).id!=='find')try{await load();if(!U.m)draw()}catch(e){if(e.code==='signin'){D=null;gate()}}};
setInterval(quiet,30000);document.addEventListener('visibilitychange',quiet);
const h=location.hash.match(/^#setup\/([A-Za-z0-9]+)$/);if(h){code=h[1];history.replaceState(null,'',location.pathname);gate()}else load().then(draw,e=>gate(e.code==='net'?why(e):''));
