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
  for(const [k,n,art,ppc,cost,price,rate,buy,rule] of G){goods[k]={n,art};st[k]={ppc,cost,price,rate,buy,rule,store:0,shop:0}}
  const at=(b,h)=>{const d=new Date(day0(b));d.setMinutes(Math.round(h*60));return b?d.getTime():Math.min(d.getTime(),now-6e4)};
  for(let b=70;b>=0;b--){
    let cash=0;const wd=new Date(day0(b)).getDay(),busy=wd===6?1.45:wd===0?.7:1;
    for(const k in st){const g=st[k];
      if(g.store+g.shop<g.rate*4&&!(g.rule==='nobuy'&&b<8)||b===70){const c=g.rule==='dear'&&b<12?5520:g.cost;ev.push({k:'in',g:k,ctn:g.buy,ppc:g.ppc,cost:c,price:g.price,date:iso(day0(b)),t:at(b,7.2),by:'o'});g.store+=g.buy*g.ppc}
      if(g.shop<g.rate*1.7&&g.store&&!(g.rule==='nomove'&&b<3)){const q=Math.min(g.store,g.ppc*Math.max(1,Math.ceil(g.rate*3/g.ppc)));ev.push({k:'move',g:k,q,t:at(b,7.7),by:'s'});g.store-=q;g.shop+=q}
      const hours=b?[9+R()*3,14+R()*4]:[0,1].map(i=>{const from=day0(0),h=(now-from)/36e5;return h>9?8+(Math.min(h,19)-8)*(i?.55+R()*.4:R()*.45):h*(i?.8:.3)});
      hours.forEach((h,i)=>{let q=Math.round(g.rate*busy*(.35+R()*.32)+(g.rate<1&&R()>.75?1:0));q=Math.min(q,g.shop);if(!q)return;g.shop-=q;
        const pay=R()>.8?'bank':R()>.95&&b?'credit':'cash',e={k:'sale',g:k,q,total:q*g.price,pay,t:at(b,h),by:'s'};if(pay==='credit')e.cust=['Hanna Bekele','Yonas Girma','Meron Alemu'][Math.floor(R()*3)];if(pay==='bank')e.bank=['CBE','Telebirr'][(b+i+k.length)%2];if(pay==='cash')cash+=e.total;ev.push(e)});
    }
    if(b%11===5){const k=['soap','biscuit','water'][b%3];if(st[k].shop>3){st[k].shop-=3;ev.push({k:'loss',g:k,q:3,why:b%2?'Damaged':'Missing',t:at(b,18),by:'s'})}}
    if(b&&cash)ev.push({k:'hand',amt:cash,t:at(b,19.500),by:'s'});
    const d=new Date(day0(b)).getDate();if(d===1)ev.push({k:'exp',n:'Rent',amt:9000,t:at(b,10),by:'o'});if(d===2)ev.push({k:'exp',n:'Wages',amt:7000,t:at(b,10),by:'o'});if(d===15)ev.push({k:'exp',n:'Electricity',amt:850,t:at(b,10),by:'o'});if(wd===1)ev.push({k:'exp',n:'Transport',amt:600,t:at(b,11),by:'o'});
  }
  const owes={};ev.filter(e=>e.pay==='credit').forEach(e=>owes[e.cust]=(owes[e.cust]||0)+e.total);
  const old=Object.keys(owes)[0];if(old)ev.push({k:'paid',cust:old,amt:owes[old],t:at(1,12),by:'s'});
  ev.sort((a,b)=>a.t-b.t).forEach((e,i)=>e.i='s'+i);
  const m=(by,text,mins)=>({i:uid()+mins,by,text,t:Math.max(day0(0),now-mins*6e4)});
  return{v:1,made:iso(now),sample:true,shop:'Selam Shop',owner:'Amina',phone:SAMPLE_PHONE,goods,ev,staff:[{id:'s',n:'Selam',phone:'0900 555 014',ok:true}],chat:[m('s','Good evening. The biscuits are almost finished.',96),m('o','Thank you. How is the cooking oil?',90),m('s','Only a little left in the shop. There is more in the store.',84)],read:{o:now,s:now}};
}
const firstBanks=()=>[{id:'CBE',n:'CBE',no:'',col:'#7d2a8c'},{id:'Telebirr',n:'Telebirr',no:'',col:'#6aa81e'}];
const blank=()=>({v:1,made:iso(Date.now()),sample:false,shop:'',owner:'Owner',goods:{},ev:[],staff:[],chat:[],read:{o:0,s:0}});

// ---------- the sums: everything on screen comes from the list of events
const ORD={in:0,price:1,move:2,sale:3,loss:4,paid:5,hand:6,exp:7};
function books(ev=S.ev){
  const P={},sales=[],losses=[],exps=[],owes={};let cash=0;
  for(const k in S.goods)P[k]={k,...S.goods[k],ppc:1,store:0,shop:0,got:0,sold:0,lost:0,rev:0,cogs:0,lossAmt:0,avg:0,price:0,last:0,paidFor:0,ins:[],sales:[],first:0};
  for(const e of [...ev].sort((a,b)=>a.t-b.t||ORD[a.k]-ORD[b.k])){const p=P[e.g];if(e.g&&!p)continue;
    if(e.k==='in'){const q=e.ctn*e.ppc,u=e.cost/e.ppc,have=p.store+p.shop;p.avg=have>0?(have*p.avg+q*u)/(have+q):u;p.ppc=e.ppc;p.last=e.cost;p.store+=q;p.got+=q;p.paidFor+=e.ctn*e.cost;if(e.price)p.price=e.price;p.ins.push(e);p.first=p.first||e.t}
    if(e.k==='price')p.price=e.price;
    if(e.k==='move'){p.store-=e.q;p.shop+=e.q}
    if(e.k==='sale'){const c=p.avg*e.q,x={...e,cost:c,profit:e.total-c};p[e.from||'shop']-=e.q;p.sold+=e.q;p.price=p.price||e.total/e.q;p.rev+=e.total;p.cogs+=c;p.sales.push(x);sales.push(x);if(e.pay==='cash')cash+=e.total;if(e.pay==='credit')owes[e.cust]=(owes[e.cust]||0)+e.total}
    if(e.k==='loss'){const c=p.avg*e.q;p.shop-=e.q;p.lost+=e.q;p.lossAmt+=c;losses.push({...e,cost:c})}
    if(e.k==='paid'){owes[e.cust]=(owes[e.cust]||0)-e.amt;if(!e.bank)cash+=e.amt}
    if(e.k==='hand')cash-=e.amt;
    if(e.k==='exp')exps.push(e);
  }
  const list=Object.values(P);const wk=day0(6);
  for(const p of list){p.left=p.store+p.shop;p.profit=p.rev-p.cogs-p.lossAmt;p.week=sum(p.sales.filter(s=>s.t>=wk),s=>s.q);const days=Math.min(7,Math.max(1,Math.round((Date.now()-p.first)/DAY)));p.rate=p.week/days;p.days=p.rate?p.left/p.rate:Infinity;p.pct=p.got?Math.round(p.sold/p.got*100):0;p.below=p.price>0&&p.left>0&&p.price<p.avg-.005}
  return{P,list,sales,losses,exps,owes,cash};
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
