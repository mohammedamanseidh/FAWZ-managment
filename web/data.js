// ---------- helpers
const $=i=>document.getElementById(i),DAY=864e5;
const E=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const sum=(a,f)=>a.reduce((t,x)=>t+f(x),0);
const num=v=>{const s=String(v==null?'':v).replace(/[,\s]/g,'');return s===''?NaN:Number(s)};
const N=(v,d=0)=>{const r=Math.abs(v)<.005?0:v;return (r<0?'−':'')+Math.abs(r).toLocaleString('en',{maximumFractionDigits:d})};
const pad=n=>String(n).padStart(2,'0');
const iso=t=>{const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const day0=(back=0,at=Date.now())=>{const d=new Date(at);return new Date(d.getFullYear(),d.getMonth(),d.getDate()-back).getTime()};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const LS={get(k,d){try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}},del(k){try{localStorage.removeItem(k)}catch(e){}}};

const SAMPLE_PHONE='0900000000';
// ---------- the sample shop: two months of trade, played day by day so every number adds up
function sample(){
  let s=20261;const R=()=>(s=(s*16807)%2147483647)/2147483647;
  const now=Date.now(),ev=[],goods={},st={};
  // key, name, art, pieces per carton, carton cost, selling price, pieces a day, cartons bought at a time, rule
  const G=[['sugar','Sugar 1 kg','sugar',20,1900,112,13,10],['oil','Cooking oil 1 L','oil',12,2640,255,7,8,'nomove'],['pasta','Pasta 500 g','pasta',20,1100,68,15,12],['soap','Laundry soap','soap',36,1260,45,11,8],['biscuit','Biscuits','biscuit',48,720,20,30,10,'nobuy'],['water','Water 1 L','water',12,180,20,22,30],['milk','Milk powder 400 g','milk',12,5040,450,3,4,'dear'],['paste','Toothpaste','paste',48,3600,95,.5,3]];
  for(const [k,n,art,ppc,cost,price,rate,buy,rule] of G){goods[k]={n,art};st[k]={ppc,cost,price,rate,buy,rule,store:0,at:[0,0]}}
  const at=(b,h)=>{const d=new Date(day0(b));d.setMinutes(Math.round(h*60));return b?d.getTime():Math.min(d.getTime(),now-6e4)};
  for(let b=70;b>=0;b--){
    const cash=[0,0];const wd=new Date(day0(b)).getDay(),busy=wd===6?1.45:wd===0?.7:1;
    for(const k in st){const g=st[k];
      if(g.store+g.at[0]+g.at[1]<g.rate*4&&!(g.rule==='nobuy'&&b<8)||b===70){const c=g.rule==='dear'&&b<12?5520:g.cost;ev.push({k:'in',g:k,ctn:g.buy,ppc:g.ppc,cost:c,price:g.price,date:iso(day0(b)),t:at(b,7.2),by:'o'});g.store+=g.buy*g.ppc}
      [.62,.38].forEach((share,w)=>{const rate=g.rate*share,sh=String(w+1),by=w?'s2':'s';
      if(g.at[w]<rate*1.7&&g.store&&!(g.rule==='nomove'&&b<3)){const q=Math.min(g.store,g.ppc*Math.max(1,Math.ceil(rate*3/g.ppc)));ev.push({k:'move',g:k,q,sh,t:at(b,7.7),by});g.store-=q;g.at[w]+=q}
      const hours=b?[9+R()*3,14+R()*4]:[0,1].map(i=>{const from=day0(0),h=(now-from)/36e5;return h>9?8+(Math.min(h,19)-8)*(i?.55+R()*.4:R()*.45):h*(i?.8:.3)});
      hours.forEach((h,i)=>{let q=Math.round(rate*busy*(.35+R()*.32)+(rate<1&&R()>.75?1:0));q=Math.min(q,g.at[w]);if(!q)return;g.at[w]-=q;
        const pay=R()>.8?'bank':R()>.95&&b?'credit':'cash',e={k:'sale',g:k,q,sh,total:q*g.price,pay,t:at(b,h),by};if(pay==='credit')e.cust=['Hanna Bekele','Yonas Girma','Meron Alemu'][Math.floor(R()*3)];if(pay==='bank')e.bank=['CBE','Telebirr'][(b+i+k.length)%2];if(pay==='cash')cash[w]+=e.total;ev.push(e)})});
    }
    if(b%11===5){const k=['soap','biscuit','water'][b%3];if(st[k].at[0]>3){st[k].at[0]-=3;ev.push({k:'loss',g:k,q:3,sh:'1',why:b%2?'Damaged':'Missing',t:at(b,18),by:'s'})}}
    if(b)cash.forEach((c,w)=>c&&ev.push({k:'hand',amt:c,sh:String(w+1),t:at(b,19.500),by:w?'s2':'s'}));
    const d=new Date(day0(b)).getDate();if(d===1)ev.push({k:'exp',n:'Rent',amt:9000,t:at(b,10),by:'o'});if(d===2)ev.push({k:'exp',n:'Wages',amt:7000,t:at(b,10),by:'o'});if(d===15)ev.push({k:'exp',n:'Electricity',amt:850,t:at(b,10),by:'o'});if(wd===1)ev.push({k:'exp',n:'Transport',amt:600,t:at(b,11),by:'o'});
  }
  const owes={};ev.filter(e=>e.pay==='credit').forEach(e=>{const k=e.sh+e.cust;owes[k]=(owes[k]||0)+e.total});
  const old=Object.keys(owes)[0];if(old)ev.push({k:'paid',cust:old.slice(1),sh:old[0],amt:owes[old],t:at(1,12),by:old[0]==='1'?'s':'s2'});
  ev.sort((a,b)=>a.t-b.t).forEach((e,i)=>e.i='s'+i);
  const m=(by,text,mins,w='s')=>({i:uid()+mins,by,w,text,t:Math.max(day0(0),now-mins*6e4)});
  return{v:1,x:2,made:iso(now),sample:true,shop:'Selam Shop',owner:'Amina',phone:SAMPLE_PHONE,goods,ev,places:[{id:'1',n:'Bole'},{id:'2',n:'Merkato'}],staff:[{id:'s',n:'Selam',phone:'0900 555 014',ok:true,sh:'1'},{id:'s2',n:'Dawit',phone:'0900 555 022',ok:true,sh:'2'}],chat:[m('s','Good evening. The biscuits are almost finished.',96),m('o','Thank you. How is the cooking oil?',90),m('s','Only a little left in the shop. There is more in the store.',84),m('s2','Merkato is open. The water arrived.',140,'s2'),m('o','Very good.',131,'s2')],read:{o:now,s:now}};
}
const firstBanks=()=>[{id:'CBE',n:'CBE',no:'',col:'#7d2a8c'},{id:'Telebirr',n:'Telebirr',no:'',col:'#6aa81e'}];
const blank=()=>({v:1,made:iso(Date.now()),sample:false,shop:'',owner:'Owner',goods:{},ev:[],places:[{id:'1',n:''}],staff:[],chat:[],read:{o:0,s:0}});

// ---------- the sums: everything on screen comes from the list of events
const ORD={in:0,price:1,move:2,sale:3,loss:4,paid:5,hand:6,exp:7};
// at: '' = all shops together, or the id of one shop. The store and the cost of goods are always shared.
function books(ev=S.ev,at=here()){
  const P={},on=e=>!at||(e.sh||'1')===at,sales=[],losses=[],exps=[],owes={};let cash=0;
  for(const k in S.goods)P[k]={k,...S.goods[k],ppc:1,store:0,shop:0,at:{},wk:{},got:0,sold:0,lost:0,rev:0,cogs:0,lossAmt:0,avg:0,price:0,last:0,paidFor:0,ins:[],sales:[],first:0};
  const wk=day0(6),put=(p,e,q)=>{const s=e.sh||'1';p.at[s]=(p.at[s]||0)+q};
  for(const e of [...ev].sort((a,b)=>a.t-b.t||ORD[a.k]-ORD[b.k])){const p=P[e.g];if(e.g&&!p)continue;
    if(e.k==='in'){const q=e.ctn*e.ppc,u=e.cost/e.ppc,have=p.store+sum(Object.values(p.at),x=>x);p.avg=have>0?(have*p.avg+q*u)/(have+q):u;p.ppc=e.ppc;p.last=e.cost;p.store+=q;p.got+=q;p.paidFor+=e.ctn*e.cost;if(e.price)p.price=e.price;p.ins.push(e);p.first=p.first||e.t}
    if(e.k==='price')p.price=e.price;
    if(e.k==='move'){p.store-=e.q;put(p,e,e.q)}
    if(e.k==='sale'){const c=p.avg*e.q,x={...e,cost:c,profit:e.total-c};if(e.from)p.store-=e.q;else put(p,e,-e.q);if(e.t>=wk)p.wk[e.sh||'1']=(p.wk[e.sh||'1']||0)+e.q;if(!on(e))continue;p.sold+=e.q;p.price=p.price||e.total/e.q;p.rev+=e.total;p.cogs+=c;p.sales.push(x);sales.push(x);if(e.pay==='cash')cash+=e.total;if(e.pay==='credit'){const k=(e.sh||'1')+'|'+e.cust;owes[k]=(owes[k]||0)+e.total}}
    if(e.k==='loss'){const c=p.avg*e.q;put(p,e,-e.q);if(!on(e))continue;p.lost+=e.q;p.lossAmt+=c;losses.push({...e,cost:c})}
    if(e.k==='paid'&&on(e)){const k=(e.sh||'1')+'|'+e.cust;owes[k]=(owes[k]||0)-e.amt;if(!e.bank)cash+=e.amt}
    if(e.k==='hand'&&on(e))cash-=e.amt;
    if(e.k==='exp'&&(!at||e.sh===at))exps.push(e);
  }
  const list=Object.values(P);
  for(const p of list){p.shop=at?p.at[at]||0:sum(Object.values(p.at),x=>x);p.left=p.store+p.shop;p.profit=p.rev-p.cogs-p.lossAmt;p.week=sum(p.sales.filter(s=>s.t>=wk),s=>s.q);const days=Math.min(7,Math.max(1,Math.round((Date.now()-p.first)/DAY)));p.dn=days;p.rate=p.week/days;p.days=p.rate?p.left/p.rate:Infinity;p.pct=p.got?Math.round(p.sold/p.got*100):0;p.below=p.price>0&&p.left>0&&p.price<p.avg-.005}
  return{at,P,list,sales,losses,exps,owes,cash};
}
const span=(a,from,to)=>a.filter(x=>x.t>=from&&x.t<to);
function period(from,to){const s=span(K.sales,from,to),l=span(K.losses,from,to),x=span(K.exps,from,to),rev=sum(s,e=>e.total),cogs=sum(s,e=>e.cost),lost=sum(l,e=>e.cost),exp=sum(x,e=>e.amt);
  const by={};s.forEach(e=>{const o=by[e.g]||(by[e.g]={p:K.P[e.g],q:0,rev:0,profit:0});o.q+=e.q;o.rev+=e.total;o.profit+=e.profit});
  const eb={};x.forEach(e=>eb[e.n]=(eb[e.n]||0)+e.amt);
  return{sales:s,rev,cogs,lost,exp,exps:x,q:sum(s,e=>e.q),gross:rev-cogs,profit:rev-cogs-lost-exp,items:Object.values(by),expBy:Object.entries(eb).sort((a,b)=>b[1]-a[1])}}
// goods bought between two dates and what sold from them in that time. Older stock is counted as sold first.
function intake(from,to){const a=iso(from),b=iso(to);return K.list.map(p=>{
  const ins=p.ins.filter(e=>e.date>=a&&e.date<b),q=sum(ins,e=>e.ctn*e.ppc);if(!q)return null;
  const outs=[...p.sales,...K.losses.filter(e=>e.g===p.k)].filter(e=>e.t<to).sort((x,y)=>x.t-y.t);
  let old=Math.max(0,sum(p.ins.filter(e=>e.date<a),e=>e.ctn*e.ppc)-sum(outs.filter(e=>e.t<from),e=>e.q)),left=q,sold=0,profit=0;
  for(const e of outs){if(e.t<from)continue;const o=Math.min(old,e.q),n=Math.min(left,e.q-o);old-=o;left-=n;if(e.k==='sale'){sold+=n;profit+=e.profit*n/e.q}else profit-=e.cost*n/e.q}
  return{p,ctn:sum(ins,e=>e.ctn),paid:sum(ins,e=>e.ctn*e.cost),q,sold,profit}}).filter(Boolean).sort((x,y)=>y.paid-x.paid)}
