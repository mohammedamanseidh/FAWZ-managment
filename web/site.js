// The page people see before they have an account. FAWZ itself is at /app.
const $=i=>document.getElementById(i),R=document.documentElement;
const get=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
// the Android app and an installed FAWZ always want the app, and so does an invitation link
const inApp=!!window.FawzApp||/FAWZ-Android/.test(navigator.userAgent),link=/^#(join|new-password)\//.test(location.hash);
if(inApp)fetch('/app').then(r=>r.text()).then(h=>{document.open();document.write(h);document.close()});
else if(link||location.pathname==='/'&&(matchMedia('(display-mode:standalone)').matches||navigator.standalone))location.replace('/app'+location.hash);
else{
let lang=get('fawz-lang')||(/^am/.test(navigator.language)?'am':'en'),n=1,P=null;
const L=(e,a)=>lang==='am'?a:e,N=v=>Number(v).toLocaleString('en');
const PLAN={month:['1 month','1 ወር',1],half:['6 months','6 ወር',6],year:['1 year','1 ዓመት',12]};
function plans(){if(!P)return;const c=Object.entries(PLAN).map(([k,[e,a,m]])=>{const v=Number((P.price[k]||{})[n])||0,o=Number(P.off[k])||0,w=Math.round(v*(100-o)/100);return v?`<div class="card">${o?`<span class="rib">${L(o+'% off',o+'% ቅናሽ')}</span>`:''}<div class="in"><h3>${L(e,a)}</h3><strong>${N(w)} <small>${L('birr','ብር')}</small></strong>${o?`<s>${N(v)} ${L('birr','ብር')}</s> `:''}${m>1?`<span class="m">${L(N(Math.round(w/m))+' birr a month','በወር '+N(Math.round(w/m))+' ብር')}</span>`:''}</div></div>`:''}).join('');$('cards').innerHTML=c||`<p>${L('No price for this yet.','ለዚህ ገና ዋጋ የለም።')}</p>`}
const say=()=>{R.lang=lang;plans()};say();
$('lang').onclick=()=>{lang=lang==='am'?'en':'am';try{localStorage.setItem('fawz-lang',JSON.stringify(lang))}catch(e){}say();step()};
const press=(box,f)=>{$(box).onclick=e=>{const b=e.target.closest('button');if(!b)return;[...$(box).children].forEach(x=>x.setAttribute('aria-pressed',x===b));f(b.dataset.k)}};
const three=k=>document.querySelectorAll('#three img').forEach(i=>i.classList.toggle('on',i.src.includes('/'+k+'-')));three('all');press('pick',three);press('count',k=>{n=+k;plans()});
// Android gets the app, an iPhone gets the way to add the icon, a computer sees both
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1,droid=/Android/.test(navigator.userAgent),G=$('get');G.className=ios?'i':droid?'a':'';
document.querySelectorAll('[data-dl]').forEach(b=>b.onclick=()=>{G.showModal();if(droid)location.href='/fawz.apk'});G.onclick=e=>{if(e.target===G)G.close()};
fetch('/api/prices',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()).then(p=>{P=p;if(p.price&&Object.values(p.price).some(x=>Object.values(x).some(v=>Number(v)>0))){$('plans').hidden=false;plans()}}).catch(()=>{});
// ---------- the store sends cartons to three shops while the page moves
const inner=s=>s.replace(/^<svg[^>]*>|<\/svg>$/g,''),names=['Bole','Merkato','Piassa'];
const VIEW=[{e:$('map'),st:[20,130,1.65],sh:[[770,0,.86],[770,160,.86],[770,320,.86]],from:[250,330],c:1.15,pal:[395,300]},{e:$('mapt'),st:[92,0,1.2],sh:[[0,400,.72],[135,400,.72],[270,400,.72]],from:[176,130],c:.85,pal:[150,232]}];
VIEW.forEach(v=>{v.e.innerHTML=`<g transform="translate(${v.st[0]} ${v.st[1]}) scale(${v.st[2]})">${inner(STORE)}</g>`+v.sh.map((s,i)=>`<g transform="translate(${s[0]} ${s[1]}) scale(${s[2]})">${inner(SHOP)}</g>`).join('')+Array.from({length:9},()=>`<g class="c"><path d="M5 15 24 7l19 8-19 8z" fill="#fff"/><path d="M5 15v20l19 9V23z" fill="#8db1fb"/><path d="M43 15v20l-19 9V23z" fill="#2b62e6"/><path d="M14.500 11 33.500 19v6l-5 2v-6L9.800 13z" fill="#0f45c4"/></g>`).join('')+v.sh.map((s,i)=>`<g class="tag" transform="translate(${s[0]+90*s[2]} ${s[1]+150*s[2]})"><rect x="-58" y="-19" width="116" height="38" rx="19" fill="#0a2f8c"/><text text-anchor="middle" y="6.500" font-size="19" font-weight="700" fill="#fff"></text></g>`).join('');v.cs=[...v.e.querySelectorAll('.c')];v.ts=[...v.e.querySelectorAll('.tag')]});
const cl=x=>Math.max(0,Math.min(1,x)),ease=x=>x*x*(3-2*x),still=matchMedia('(prefers-reduced-motion:reduce)').matches,H=[...document.querySelectorAll('.steps h2')];
function step(){const r=$('flow').getBoundingClientRect(),p=still?.62:cl(-(r.top-71)/(r.height-innerHeight+71));
  const k=p<.27?0:p<.66?1:2;H.forEach((h,i)=>h.classList.toggle('on',still?i===1:i===k));
  VIEW.forEach((v,j)=>{const wide=j===0;v.cs.forEach((c,i)=>{const s=i%3,row=i/3|0,a=ease(cl((p-i*.018)/.16)),b=ease(cl((p-.28-i*.028)/.2)),t=v.sh[s],px=v.pal[0]+s*(wide?52:34),py=v.pal[1]-row*(wide?40:29)+(wide?80:60),x0=v.from[0],y0=v.from[1],ex=t[0]+90*t[2]-24*v.c,ey=t[1]+95*t[2];
    const x=x0+(px-x0)*a+(ex-px)*b,y=y0+(py-y0)*a+(ey-py)*b-Math.sin(Math.PI*b)*(wide?60:26),z=v.c*(1-.25*b);c.setAttribute('transform',`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${z.toFixed(3)})`);c.style.opacity=Math.min(cl(a*6),1-cl((b-.86)*7.2))});
    v.ts.forEach((g,i)=>{const q=ease(cl((p-.62)/.3)),val=[4665,2605,3180][i];g.style.opacity=cl((p-.6)*12);g.lastChild.textContent=N(Math.round(val*q))+' '+L('birr','ብር')})})}
let due=0;const soon=()=>{if(!due)due=requestAnimationFrame(()=>{due=0;step()})};addEventListener('scroll',soon,{passive:true});addEventListener('resize',soon);step();
}
