// FAWZ online: serves the app at /, the portal at /portal, and the API both use.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { promisify } from 'node:util';
import * as webpush from 'web-push';
import pg from 'pg';

const DAY = 864e5, PORT = process.env.PORT || 3000, LIVE = process.env.NODE_ENV === 'production';
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
db.on('error', e => console.error('database', e.message));
pg.types.setTypeParser(20, Number); // bigint: revisions and times in ms, all below 2^53
const q = async (s, a = [], c = db) => (await c.query(s, a)).rows;
const one = async (...a) => (await q(...a))[0];
async function tx(f) {
  const c = await db.connect();
  try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r }
  catch (e) { await c.query('rollback').catch(() => {}); throw e }
  finally { c.release() }
}

// ---------- small parts
class Stop extends Error { constructor(code, status = 400) { super(code); this.code = code; this.status = status } }
const need = (ok, code, status) => { if (!ok) throw new Stop(code, status) };
const rnd = (n = 12) => { const A = 'abcdefghijkmnpqrstuvwxyz23456789', b = crypto.randomBytes(n); return [...b].map(x => A[x % 32]).join('') };
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const scrypt = promisify(crypto.scrypt);
const seal = async pw => { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + (await scrypt(pw, s, 32)).toString('hex') };
const right = async (pw, x) => { const [s, h] = (x || 'none:' + '0'.repeat(64)).split(':'), y = await scrypt(String(pw), s, 32); return crypto.timingSafeEqual(y, Buffer.from(h, 'hex')) && !!x };
const p9 = v => { let d = String(v ?? '').replace(/\D/g, ''); if (d.length > 9 && d.startsWith('251')) d = d.slice(3); return d.replace(/^0/, '') };
const phone = v => { const d = p9(v); need(d.length === 9, 'phone'); return '0' + d };
const text = (v, max, code) => { const s = typeof v === 'string' ? v.trim() : ''; need(s && s.length <= max, code); return s };
const passw = v => { need(typeof v === 'string' && v.length >= 8 && v.length <= 200, 'short'); return v };
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const BANKS = [{ id: 'CBE', n: 'CBE', no: '', col: '#7d2a8c' }, { id: 'Telebirr', n: 'Telebirr', no: '', col: '#6aa81e' }];
const note = (s, c) => q('insert into log(s) values($1)', [s], c);

// ---------- limits, kept in memory (one server)
const hits = new Map();
setInterval(() => { const n = Date.now(); for (const [k, v] of hits) if (v.until < n) hits.delete(k) }, 6e4).unref();
const over = (k, max) => { const h = hits.get(k); return !!h && h.until > Date.now() && h.n >= max };
const hit = (k, mins) => { let h = hits.get(k); if (!h || h.until < Date.now()) hits.set(k, h = { n: 0, until: Date.now() + mins * 6e4 }); h.n++ };
const limit = (k, max, mins) => { need(!over(k, max), 'wait', 429); hit(k, mins) };

// ---------- sessions
const cookie = (r, n) => (r.headers.cookie || '').split(/; */).map(x => x.split('=')).find(x => x[0] === n)?.[1];
const setCookie = (res, n, v, days) => res.setHeader('Set-Cookie', `${n}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${LIVE ? '; Secure' : ''}`);
async function open(res, u, c) {
  const t = crypto.randomBytes(32).toString('base64url');
  await q('insert into sessions values($1,$2,$3)', [sha(t), u.id, new Date(Date.now() + 90 * DAY)], c);
  return () => setCookie(res, 'fawz', t, 90);
}
async function user(req, late) { // late: an owner whose time has ended can still buy
  const t = cookie(req, 'fawz');
  const u = t && await one('select u.*,s.off shop_off,s.until from sessions x join users u on u.id=x.user_id join shops s on s.id=u.shop_id where x.token=$1 and x.until>now()', [sha(t)]);
  need(u && !u.gone && !u.off, 'signin', 401); need(!u.shop_off, 'paused', 403); need(late || u.until > new Date(), 'ended', 402);
  u.sid = u.role === 'o' ? 'o' : u.id; return u;
}
const who = u => ({ id: u.role === 'o' ? 'o' : u.id, uid: u.id });
const clash = e => { const c = e.code === '23505' && { users_phone: 'taken', buys_one: 'waiting', buys_ref: 'ref' }[e.constraint]; if (c) throw new Stop(c); throw e };

// ---------- the records of one shop. The shop row is locked while records are added, so
// revisions never arrive out of order and two phones cannot sell the same last piece.
const ID = /^[A-Za-z0-9-]{4,40}$/, C = /^#[0-9a-f]{6}$/i, PIC = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const int = (v, max) => { need(Number.isInteger(v) && v > 0 && v <= max, 'bad'); return v };
const amt = v => { need(typeof v === 'number' && v > 0 && v <= 1e10, 'bad'); return Math.round(v * 100) / 100 };
const oneOf = (v, l) => { need(l.includes(v), 'bad'); return v };
const STAFF = ['move', 'sale', 'loss', 'paid', 'hand'];
function event(e, banks) {
  const pays = () => ({ bank: oneOf(e.bank, banks.map(b => b.id)) });
  return {
    in: () => { need(/^\d{4}-\d\d-\d\d$/.test(e.date) && !isNaN(Date.parse(e.date)), 'bad'); return { ctn: int(e.ctn, 1e6), ppc: int(e.ppc, 1e5), cost: amt(e.cost), price: e.price ? amt(e.price) : 0, date: e.date } },
    price: () => ({ price: Number.isFinite(e.price) && e.price > 0 && e.price < 1e10 ? e.price : need(0, 'bad') }),
    move: () => ({ q: int(e.q, 1e9) }),
    sale: () => ({ q: int(e.q, 1e9), total: amt(e.total), pay: oneOf(e.pay, ['cash', 'bank', 'credit']), ...(e.from === 'store' ? { from: 'store' } : {}), ...(e.pay === 'bank' ? pays() : {}), ...(e.pay === 'credit' ? { cust: text(e.cust, 60, 'bad') } : {}) }),
    loss: () => ({ q: int(e.q, 1e9), why: oneOf(e.why, ['Damaged', 'Missing']) }),
    paid: () => ({ cust: text(e.cust, 60, 'bad'), amt: amt(e.amt), ...(e.bank ? pays() : {}) }),
    hand: () => ({ amt: amt(e.amt) }),
    exp: () => ({ n: text(e.n, 60, 'bad'), amt: amt(e.amt) })
  }[e.k]();
}
const HERE = `coalesce(d->>'sh','1')`; // records from before there were more shops belong to the first
const stock = (c, shop, g, sh) => one(`select
  coalesce(sum(case k when 'in' then (d->>'ctn')::numeric*(d->>'ppc')::numeric when 'move' then -(d->>'q')::numeric when 'sale' then case when d->>'from'='store' then -(d->>'q')::numeric end end),0)::float8 store,
  coalesce(sum(case k when 'move' then (d->>'q')::numeric when 'loss' then -(d->>'q')::numeric when 'sale' then case when d->>'from' is null then -(d->>'q')::numeric end end) filter(where ${HERE}=$3),0)::float8 shop
  from events where shop_id=$1 and g=$2 and not void`, [shop, g, sh], c);
const cash = async (c, shop, sh) => (await one(`select coalesce(sum(case when k='sale' and d->>'pay'='cash' then (d->>'total')::numeric when k='paid' and d->>'bank' is null then (d->>'amt')::numeric when k='hand' then -(d->>'amt')::numeric end),0)::float8 v from events where shop_id=$1 and not void and k in('sale','paid','hand') and ${HERE}=$2`, [shop, sh], c)).v;
const owes = async (c, shop, cust, sh) => (await one(`select coalesce(sum(case when k='sale' then (d->>'total')::numeric else -(d->>'amt')::numeric end),0)::float8 v from events where shop_id=$1 and not void and d->>'cust'=$2 and (k='paid' or k='sale' and d->>'pay'='credit') and ${HERE}=$3`, [shop, cust, sh], c)).v;
const opened = shop => shop.places.filter(p => !p.off);

async function apply(c, u, shop, op, rev) {
  const boss = u.role === 'o', S = shop.id, now = Date.now();
  const when = t => Number.isFinite(t) && t > 0 ? Math.min(Math.round(t), now) : now;
  if (op.op === 'good') {
    need(boss, 'no'); need(ID.test(op.k), 'bad'); const g = obj(op.d), d = { n: text(g.n, 50, 'bad') };
    if (g.img) { need(typeof g.img === 'string' && g.img.length < 9e4 && PIC.test(g.img), 'bad'); d.img = g.img }
    await q('insert into goods values($1,$2,$3,$4) on conflict(shop_id,k) do update set d=$3,rev=$4', [S, op.k, d, rev], c);
  } else if (op.op === 'ev') {
    const e = obj(op.e); need(ID.test(e.i), 'bad'); need([...STAFF, 'in', 'price', 'exp'].includes(e.k), 'bad'); need(boss || STAFF.includes(e.k), 'no');
    if (await one('select 1 from events where shop_id=$1 and i=$2', [S, e.i], c)) return; // sent twice
    const d = event(e, shop.banks), g = ['in', 'price', 'move', 'sale', 'loss'].includes(e.k) ? e.g : null;
    // which shop it happened in. Staff always record for their own shop. An expense can be for all shops.
    const sh = boss ? String(e.sh || '1') : u.place;
    if (STAFF.includes(e.k) || e.k === 'exp' && e.sh) { need(boss || !e.sh || e.sh === sh, 'bad'); need((e.k === 'paid' ? shop.places : opened(shop)).some(p => p.id === sh), 'bad'); d.sh = sh }
    if (g != null) {
      need(ID.test(g) && await one('select 1 from goods where shop_id=$1 and k=$2', [S, g], c), 'stock');
      if (d.q) { const s = await stock(c, S, g, sh); need(d.q <= s[e.k === 'move' || d.from === 'store' ? 'store' : 'shop'], 'stock') }
    }
    if (e.k === 'hand') need(d.amt <= await cash(c, S, sh) + .01, 'cash');
    if (e.k === 'paid') need(d.amt <= await owes(c, S, d.cust, sh) + .01, 'owes');
    await q('insert into events(shop_id,i,k,g,by,t,d,rev) values($1,$2,$3,$4,$5,$6,$7,$8)', [S, e.i, e.k, g, u.sid, when(e.t), d, rev], c);
  } else if (op.op === 'void') {
    need(ID.test(op.i), 'bad'); const e = await one('select * from events where shop_id=$1 and i=$2 and not void', [S, op.i], c); if (!e) return;
    need(e.by === u.sid && now - new Date(e.at) < 36e5, 'late');
    await q('update events set void=true,rev=$3 where shop_id=$1 and i=$2', [S, op.i, rev], c); const sh = e.d.sh || '1';
    if (e.g) { const s = await stock(c, S, e.g, sh); need(s.store >= 0 && s.shop >= 0, 'late') }
    need(await cash(c, S, sh) >= -.01, 'late'); if (e.d.cust) need(await owes(c, S, e.d.cust, sh) >= -.01, 'late');
    await q(`update chat set void=true,rev=$3 where shop_id=$1 and d->>'ref'=$2`, [S, op.i, rev], c);
  } else if (op.op === 'chat') {
    const m = obj(op.m), d = {}; need(ID.test(m.i), 'bad');
    // every staff member has a chat of their own with the owner
    d.w = boss ? String(m.w || '') : u.id; if (boss) need(await one("select 1 from users where shop_id=$1 and id=$2 and role='s'", [S, d.w], c), 'bad');
    if (m.calc) { need(Array.isArray(m.calc) && m.calc.length <= 20, 'bad'); d.calc = m.calc.map(x => { need(Array.isArray(x) && Number.isFinite(x[1]), 'bad'); return [text(x[0], 40, 'bad'), x[1]] }) }
    else if (m.amt) { d.amt = amt(m.amt); need(ID.test(m.ref) && await one(`select 1 from events where shop_id=$1 and i=$2 and k='hand' and not void`, [S, m.ref], c), 'bad'); d.ref = m.ref }
    else d.text = text(m.text, 1000, 'bad');
    await q('insert into chat(shop_id,i,by,t,d,rev) values($1,$2,$3,$4,$5,$6) on conflict do nothing', [S, m.i, u.sid, when(m.t), d, rev], c);
  } else if (op.op === 'banks') {
    need(boss, 'no'); need(Array.isArray(op.banks) && op.banks.length <= 40, 'bad');
    shop.banks = op.banks.map(b => { b = obj(b); need(ID.test(b.id) || b.id === 'CBE', 'bad'); need(C.test(b.col), 'bad'); return { id: b.id, n: text(b.n, 24, 'bad'), no: String(b.no ?? '').slice(0, 24), col: b.col, ...(b.off ? { off: true } : {}) } });
    await q('update shops set banks=$2 where id=$1', [S, JSON.stringify(shop.banks)], c);
  } else if (op.op === 'name') await q('update users set name=$2 where id=$1', [u.id, text(op.n, 40, 'bad')], c);
  else if (op.op === 'shop') { need(boss, 'no'); shop.name = text(op.n, 40, 'bad'); await q('update shops set name=$2 where id=$1', [S, shop.name], c) }
  else throw new Stop('bad');
}
async function sync(u, b) {
  need(b.ops == null || Array.isArray(b.ops) && b.ops.length <= 60, 'bad'); const ops = b.ops || [], bad = [];
  return tx(async c => {
    const shop = await one(`select * from shops where id=$1 ${ops.length ? 'for update' : 'for share'}`, [u.shop_id], c); need(!shop.off, 'paused', 403);
    if (ops.length) {
      const rev = shop.rev + 1;
      for (const [n, op] of ops.entries()) {
        await c.query('savepoint a');
        try { await apply(c, u, shop, obj(op), rev); await c.query('release savepoint a') }
        catch (e) { await c.query('rollback to savepoint a'); if (!(e instanceof Stop)) console.error('record refused', e.message); bad.push({ n, why: e instanceof Stop ? e.code : 'bad' }) }
      }
      await q('update shops set rev=$2 where id=$1', [shop.id, rev], c); shop.rev = rev;
    }
    const since = Number.isInteger(b.since) && b.since >= u.fresh && b.since <= shop.rev ? b.since : 0, a = [shop.id, since], boss = u.role === 'o', mine = boss ? a : [...a, u.place];
    const ev = await q(`select i,k,g,by,t,d,void from events where shop_id=$1 and rev>$2 ${since ? '' : 'and not void'} ${boss ? '' : `and k<>'exp' and (k in('in','price','move') or ${HERE}=$3 or k='sale' and d->>'from'='store')`} order by t`, mine, c);
    const chat = await q(`select i,by,t,d,void from chat where shop_id=$1 and rev>$2 ${boss ? '' : `and coalesce(d->>'w',$3)=$3 and (d->>'w' is not null or by in('o',$3))`} order by t desc limit ${boss ? 600 : 300}`, boss ? a : [...a, u.id], c);
    const goods = await q('select k,d from goods g where shop_id=$1 and (rev>$2 or exists(select 1 from events e where e.shop_id=$1 and e.g=g.k and e.rev>$2 and e.k=\'in\' and not e.void))', a, c);
    const people = await q('select id,role,name,phone,code,place,pw is not null ok,gone from users where shop_id=$1 order by made', [shop.id], c), o = people.find(p => p.role === 'o');
    const msgs = await q('select id,text,(extract(epoch from at)*1000)::float8 t from msgs where (shop_id is null or shop_id=$1) and at>=$2 order by id desc limit 5', [shop.id, shop.joined], c);
    return {
      v: VER, rev: shop.rev, since, now: Date.now(), bad, goods, gone: [...ev, ...chat].filter(x => x.void).map(x => x.i),
      // staff phones never receive what the goods cost
      ev: ev.filter(x => !x.void).map(x => ({ i: x.i, k: x.k, ...(x.g ? { g: x.g } : {}), by: x.by, t: x.t, ...x.d, ...(!boss && x.k === 'in' ? { cost: 0 } : {}), ...(!boss && x.k === 'sale' && (x.d.sh || '1') !== u.place ? { total: 0, pay: '', bank: '', cust: '' } : {}) })), // nor what another shop earned
      chat: chat.filter(x => !x.void).reverse().map(x => ({ i: x.i, by: x.by, t: x.t, ...x.d })),
      meta: {
        shop: shop.name, owner: o.name, phone: boss ? o.phone : '', banks: shop.banks, msgs, me: who(u), places: boss ? shop.places : shop.places.filter(p => p.id === u.place),
        sub: { until: +shop.until, ...(boss ? { plan: shop.plan, wait: !!await one("select 1 from buys where shop_id=$1 and state='wait'", [shop.id], c) } : {}) },
        staff: people.filter(p => p.role === 's' && !p.gone).filter(p => boss || p.ok && p.place === u.place).map(p => ({ id: p.id, n: p.name, sh: p.place, ok: p.ok, phone: boss || p.id === u.id ? p.phone : '', ...(boss && !p.ok ? { code: p.code } : {}) })),
        gone: people.filter(p => p.gone).map(p => ({ id: p.id, n: p.name }))
      }
    };
  });
}

// ---------- what the portal decides: prices, SMS service
const conf = async k => (await one('select d from settings where k=$1', [k]))?.d || {};
const setConf = (k, d) => q('insert into settings values($1,$2) on conflict(k) do update set d=$2', [k, d]);
const MONTHS = { month: 1, half: 6, year: 12 };
// the price of a plan for n shops, and the day it would run to. Time that is left is kept; when the
// number of shops changes, it is worth as many days as its price buys at the new number.
async function quote(shop, b) {
  const n = oneOf(b.n, [1, 2, 3]), plan = oneOf(b.plan, Object.keys(MONTHS)), P = await conf('plans'), price = (p, i) => Number(P.price?.[p]?.[i]) || 0, list = price(plan, n); need(list > 0, 'price');
  let promo = null; if (b.promo) { promo = await one('select * from promos where code=$1 and not off', [String(b.promo).trim().toUpperCase()]); need(promo, 'promo') }
  const off = P.off?.[plan] || 0, sale = Math.round(list * (100 - off) / 100), pay = Math.round(sale * (100 - (promo?.pct || 0)) / 100);
  return { n, plan, list, off, sale, pay, promo, until: +runs(shop, plan, n, price) };
}
function runs(shop, plan, n, price) {
  let left = Math.max(0, shop.until - Date.now()); const was = shop.plan?.n; if (was && was !== n && price('month', was) && price('month', n)) left *= price('month', was) / price('month', n);
  const d = new Date(Date.now() + left), day = d.getUTCDate(); d.setUTCMonth(d.getUTCMonth() + MONTHS[plan]); if (d.getUTCDate() !== day) d.setUTCDate(0); return d;
}
const smsOn = async () => !!(await conf('sms')).token;
async function sms(to, msg) {
  const c = await conf('sms'), at = process.env.SMS_BASE, num = '251' + to.slice(1); let r, j;
  try {
    const stop = AbortSignal.timeout(15000);
    r = c.by === 'geez' ? await fetch((at || 'https://api.geezsms.com/api/v1') + '/sms/send', { method: 'POST', signal: stop, body: new URLSearchParams({ token: c.token, phone: num, msg, ...(c.from ? { shortcode_id: c.from } : {}) }) })
      : await fetch((at || 'https://api.afromessage.com/api') + '/send', { method: 'POST', signal: stop, headers: { Authorization: 'Bearer ' + c.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ to: '+' + num, message: msg, ...(c.from ? { from: c.from } : {}), ...(c.sender ? { sender: c.sender } : {}) }) });
    j = await r.json().catch(() => ({}));
  } catch (e) { j = {} }
  const ok = !!r?.ok && (c.by === 'geez' ? j.error === false || j.success === true : j.acknowledge === 'success');
  if (ok) await q("delete from settings where k='smsbad'"); else { const why = String(j.msg || j.message || j.response?.errors?.[0] || (r ? 'answer ' + r.status : 'no answer')).slice(0, 160); console.error('SMS not sent:', why); await setConf('smsbad', { t: Date.now(), why }) }
  need(ok, 'sms', 502);
}
async function sendCode(p, kind, ip) {
  limit('sms:' + p, 3, 15); limit('sms:' + ip, 12, 60); limit('sms', 500, 1440); // SMS costs money, so nobody can send many
  const code = String(crypto.randomInt(1e6)).padStart(6, '0'); await q("insert into codes values($1,$2,0,now()+interval '10 minutes') on conflict(k) do update set h=$2,tries=0,until=excluded.until", [kind + p, sha(p + code)]);
  await sms(p, `FAWZ: ${code} is your code. It works for 10 minutes. Do not give it to anyone.`);
}
async function proved(p, kind, code) {
  if (!await smsOn()) return; need(code, 'code'); const r = await one('update codes set tries=tries+1 where k=$1 and until>now() and tries<5 returning h', [kind + p]);
  need(r && r.h === sha(p + String(code).trim()), 'code'); if (kind === 'pass') await q('delete from codes where k=$1', [kind + p]);
}

// ---------- what each address does
// ---------- notifications: who sold what, to the phones of the owner
const PUSHERS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
let keys; const vapid = async () => { if (!keys) { await q("insert into settings values('vapid',$1) on conflict do nothing", [webpush.generateVAPIDKeys()]); keys = await conf('vapid') } return keys };
async function saleNews(shop, where, rev, lang) {
  const l = await q(`select e.d,e.by,g.d->>'n' item,u.name from events e join goods g on g.shop_id=e.shop_id and g.k=e.g left join users u on u.shop_id=e.shop_id and u.id=e.by where e.shop_id=$1 and e.${where} and e.k='sale' and e.by<>'o' and not e.void order by e.t desc limit 200`, [shop, rev]); if (!l.length) return null;
  const am = lang === 'am', n = v => Math.round(v * 100) / 100, birr = v => n(v).toLocaleString('en') + (am ? ' ብር' : ' birr'), ps = (await one('select places from shops where id=$1', [shop])).places, at = id => ps.length > 1 ? ps.find(p => p.id === (id || '1'))?.n : '';
  const all = birr(l.reduce((a, e) => a + e.d.total, 0)), one1 = l[0], q1 = one1.d.q, w = one1.name || '';
  if (l.length === 1) return { n: 1, title: am ? `${w} ${q1} ፍሬ ${one1.item} ሸጧል` : `${w} sold ${q1} ${q1 === 1 ? 'piece' : 'pieces'} of ${one1.item}`, body: [all, at(one1.d.sh)].filter(Boolean).join(', ') };
  return { n: l.length, title: am ? `${l.length} አዲስ ሽያጮች፣ ${all}` : `${l.length} new sales, ${all}`, body: [...new Set(l.map(e => e.name).filter(Boolean))].join(', ') };
}
async function tell(u, rev) {
  const to = await q("select p.* from pushes p join users u on u.id=p.user_id where u.shop_id=$1 and u.role='o' and not u.off", [u.shop_id]); if (!to.length) return; const k = await vapid();
  await Promise.all(to.map(async p => {
    const m = await saleNews(u.shop_id, 'rev=$2', rev, p.lang); if (!m) return;
    const x = webpush.generateRequestDetails({ endpoint: p.url, keys: p.keys }, JSON.stringify({ title: m.title, body: m.body, tag: 'sale-' + rev }), { vapidDetails: { subject: 'https://fawz-production.up.railway.app', ...k }, TTL: 86400, urgency: 'high' });
    const r = await fetch(x.endpoint, { method: 'POST', headers: x.headers, body: x.body, redirect: 'error', signal: AbortSignal.timeout(10000) });
    if (r.status === 404 || r.status === 410) await q('delete from pushes where url=$1', [p.url]); else if (!r.ok) console.error('notification refused', r.status);
  }));
}
const link = async code => {
  need(typeof code === 'string' && /^[a-z0-9]{8,40}$/.test(code), 'link');
  const u = await one('select u.*,s.name shop from users u join shops s on s.id=u.shop_id where u.code=$1 and not u.gone and not u.off and not s.off', [code]);
  if (u) return { u, kind: 'join' };
  const r = await one('select u.*,s.name shop from resets r join users u on u.id=r.user_id join shops s on s.id=u.shop_id where r.code=$1 and r.until>now() and not u.gone', [sha(code)]);
  need(r, 'link'); return { u: r, kind: 'reset' };
};
const API = {
  async signin({ b, ip, res }) {
    const p = phone(b.phone), k = `in:${p}:${ip}`; need(!over(k, 8) && !over('in:' + p, 40), 'wait', 429);
    const u = await one('select u.*,s.off shop_off from users u join shops s on s.id=u.shop_id where phone=$1 and not gone', [p]);
    if (!await right(b.pass, u?.pw)) { hit(k, 15); hit('in:' + p, 15); throw new Stop('wrong') }
    need(!u.off, 'blocked', 403); need(!u.shop_off, 'paused', 403); hits.delete(k);
    (await open(res, u))(); return who(u);
  },
  async signup({ b, ip, res }) {
    const name = text(b.name, 40, 'name'), shop = text(b.shop, 40, 'shop'), p = phone(b.phone), pass = passw(b.pass); limit('up:' + ip, 30, 60);
    await proved(p, 'up', b.code); const pw = await seal(pass), sid = rnd(), u = { id: rnd(), role: 'o' };
    const done = await tx(async c => {
      await q('insert into shops(id,name,banks) values($1,$2,$3)', [sid, shop, JSON.stringify(BANKS)], c);
      await q(`insert into users(id,shop_id,role,name,phone,pw) values($1,$2,'o',$3,$4,$5)`, [u.id, sid, name, p, pw], c);
      await note(`${shop} created an account`, c); return open(res, u, c);
    }).catch(clash); done(); return who(u);
  },
  async signout({ req, res }) { const t = cookie(req, 'fawz'); if (t) await q('delete from sessions where token=$1', [sha(t)]); setCookie(res, 'fawz', '', 0); return {} },
  async forgot({ b, ip }) {
    const p = phone(b.phone); limit('forgot:' + ip, 20, 60);
    if (await smsOn()) { if (await one('select 1 from users where phone=$1 and not gone and pw is not null', [p])) await sendCode(p, 'pass', ip); return { sms: true } }
    await q('insert into asks(user_id) select id from users where phone=$1 and not gone on conflict(user_id) do update set at=now()', [p]); return {}; // the same answer whether or not there is an account
  },
  // a code by SMS before an account is made. Without an SMS service the answer is { sms: false } and the app goes on.
  async code({ b, ip }) {
    const p = phone(b.phone), kind = oneOf(b.kind, ['up', 'join']); limit('code:' + ip, 20, 60);
    let me = null; if (kind === 'join') { const l = await link(b.link); need(l.kind === 'join', 'link'); me = l.u.id }
    need(!await one('select 1 from users where phone=$1 and not gone and id is distinct from $2', [p, me]), 'taken');
    if (!await smsOn()) return { sms: false }; await sendCode(p, kind, ip); return { sms: true };
  },
  async check({ b, ip }) { // the code for a forgotten password gives a link for a new one
    limit('check:' + ip, 40, 60); const p = phone(b.phone); need(await smsOn(), 'code'); await proved(p, 'pass', b.code);
    const u = await one('select id from users where phone=$1 and not gone', [p]); need(u, 'code'); return { code: await resetLink(u.id) };
  },
  async link({ b, ip }) { limit('link:' + ip, 60, 15); const { u, kind } = await link(b.code); return { kind, shop: u.shop, name: u.name, phone: u.phone } },
  async join({ b, ip, res }) {
    limit('link:' + ip, 60, 15); const { u, kind } = await link(b.code), pass = passw(b.pass); if (kind === 'join') await proved(phone(b.phone), 'join', b.sms); const pw = await seal(pass);
    const done = await tx(async c => {
      if (kind === 'join') {
        const n = await q('update users set name=$2,phone=$3,pw=$4,code=null where id=$1 and code=$5 returning id', [u.id, text(b.name, 40, 'name'), phone(b.phone), pw, b.code], c); need(n.length, 'link');
        await note(`${text(b.name, 40, 'name')} joined ${u.shop}`, c);
      } else {
        need((await q('delete from resets where code=$1 returning code', [sha(b.code)], c)).length, 'link');
        await q('update users set pw=$2 where id=$1', [u.id, pw], c); if (!u.shop) { const n = text(b.shop, 40, 'shop'); await q('update shops set name=$2 where id=$1', [u.shop_id, n], c); await note(`${u.name} opened ${n}`, c) }
        await q('delete from resets where user_id=$1', [u.id], c); await q('delete from asks where user_id=$1', [u.id], c); await q('delete from sessions where user_id=$1', [u.id], c);
      }
      return open(res, u, c);
    }).catch(clash); done(); return who(u);
  },
  async sync({ req, b }) { const u = await user(req), r = await sync(u, b); if (u.role !== 'o' && (b.ops || []).some(o => o?.op === 'ev' && o.e?.k === 'sale')) tell(u, r.rev).catch(e => console.error('notification', e.message)); await q(`update shops set last=now() where id=$1 and (last is null or last<now()-interval '1 minute')`, [u.shop_id]); return r },
  async invite({ req, b }) {
    const u = await user(req); need(u.role === 'o', 'no', 403); const n = text(b.n, 40, 'name'), p = phone(b.phone), id = rnd(), sh = String(b.sh || '1');
    need(opened(await one('select places from shops where id=$1', [u.shop_id])).some(x => x.id === sh), 'bad');
    need((await one('select count(*)::int n from users where shop_id=$1 and not gone', [u.shop_id])).n < 50, 'many');
    await q(`insert into users(id,shop_id,role,name,phone,code,place) values($1,$2,'s',$3,$4,$5,$6)`, [id, u.shop_id, n, p, rnd(16), sh]).catch(clash); return { id };
  },
  async unstaff({ req, b }) {
    const u = await user(req); need(u.role === 'o', 'no', 403);
    const r = await one(`update users set gone=true,code=null,pw=null where id=$1 and shop_id=$2 and role='s' returning id`, [String(b.id), u.shop_id]); if (r) await q('delete from sessions where user_id=$1', [r.id]); return {};
  },
  async move({ req, b }) { // a staff member goes to another shop: their phone then takes a new copy
    const u = await user(req); need(u.role === 'o', 'no', 403); const sh = String(b.sh);
    return tx(async c => { const s = await one('select * from shops where id=$1 for update', [u.shop_id], c); need(opened(s).some(x => x.id === sh), 'bad'); const rev = s.rev + 1; await q('update shops set rev=$2 where id=$1', [s.id, rev], c); await q("update users set place=$3,fresh=$4 where id=$1 and shop_id=$2 and role='s'", [String(b.id), s.id, sh, rev], c); return {} });
  },
  async place({ req, b }) { // add, rename or close a shop
    const u = await user(req); need(u.role === 'o', 'no', 403);
    return tx(async c => {
      const s = await one('select * from shops where id=$1 for update', [u.shop_id], c), rev = s.rev + 1, P = s.places, x = P.find(p => p.id === b.id && !p.off);
      if (b.do === 'add') {
        need(opened(s).length < 3, 'three'); need(!s.plan || opened(s).length < s.plan.n, 'slots');
        P.push({ id: String(Math.max(...P.map(p => +p.id)) + 1), n: text(b.n, 24, 'shop') }); if (b.first && !P[0].n) P[0].n = text(b.first, 24, 'shop');
      } else if (b.do === 'name') { need(x, 'bad'); x.n = text(b.n, 24, 'shop') }
      else if (b.do === 'close') { // what is left goes back to the store, the cash to the owner. Its old sales stay in the report.
        need(x && opened(s).length > 1, 'bad'); need(!await one("select 1 from users where shop_id=$1 and role='s' and not gone and place=$2", [s.id, x.id], c), 'staff');
        const add = (k, g, d) => q("insert into events(shop_id,i,k,g,by,t,d,rev) values($1,$2,$3,$4,'o',$5,$6,$7)", [s.id, rnd(14), k, g, Date.now(), { ...d, sh: x.id }, rev], c);
        for (const { k } of await q('select k from goods where shop_id=$1', [s.id], c)) { const v = (await stock(c, s.id, k, x.id)).shop; if (v > 0) await add('move', k, { q: -v }) }
        const left = await cash(c, s.id, x.id); if (left > .01) await add('hand', null, { amt: Math.round(left * 100) / 100 }); x.off = true;
      } else throw new Stop('bad');
      await q('update shops set places=$2,rev=$3 where id=$1', [s.id, JSON.stringify(P), rev], c); return { id: P[P.length - 1].id };
    });
  },
  // ---- notifications for the owner when the staff sell
  async pushkey({ req }) { await user(req); return { key: (await vapid()).publicKey } },
  async push({ req, b }) {
    const u = await user(req, true); if (b.off) { await q('delete from pushes where url=$1 and user_id=$2', [String(b.off), u.id]); return {} }
    need(u.role === 'o', 'no', 403); const s = obj(b.sub), k = obj(s.keys); let host; try { const x = new URL(s.endpoint); need(x.protocol === 'https:' || !LIVE, 'bad'); host = x.host } catch { throw new Stop('bad') }
    need(PUSHERS.test(host) || !LIVE && host.startsWith('localhost'), 'bad'); need(s.endpoint.length < 1000 && /^[\w-]{80,100}={0,2}$/.test(k.p256dh) && /^[\w-]{20,26}={0,2}$/.test(k.auth), 'bad');
    await q('insert into pushes(url,user_id,keys,lang) values($1,$2,$3,$4) on conflict(url) do update set user_id=$2,keys=$3,lang=$4,at=now()', [s.endpoint, u.id, { p256dh: k.p256dh, auth: k.auth }, b.lang === 'am' ? 'am' : 'en']);
    await q('delete from pushes where user_id=$1 and url not in(select url from pushes where user_id=$1 order by at desc limit 10)', [u.id]); return {};
  },
  // the Android app asks this now and then while it is closed
  async alerts({ req, b }) {
    const u = await user(req); need(u.role === 'o', 'no', 403); const s = await one('select rev from shops where id=$1', [u.shop_id]), since = Number.isInteger(b.since) && b.since >= 0 && b.since <= s.rev ? b.since : s.rev;
    return { rev: s.rev, ...(since < s.rev ? await saleNews(u.shop_id, 'rev>$2', since, b.lang) : null) };
  },
  // ---- subscription, for the owner only
  async prices() { const p = await conf('plans'); return { price: p.price || {}, off: p.off || {} } }, // also on the website
  async plans({ req }) {
    const u = await user(req, true); need(u.role === 'o', 'no', 403); const s = await one('select * from shops where id=$1', [u.shop_id]), p = await conf('plans');
    const w = await one(`select id,plan,n,pay::float8 pay,ref,bank from buys where shop_id=$1 and state='wait'`, [s.id]), l = await one(`select state from buys where shop_id=$1 order by at desc limit 1`, [s.id]);
    return { price: p.price || {}, off: p.off || {}, pay: p.pay || [], until: +s.until, plan: s.plan, open: opened(s).length, wait: w || null, refused: l?.state === 'no', now: Date.now() };
  },
  async quote({ req, b }) { const u = await user(req, true); need(u.role === 'o', 'no', 403); if (b.promo) limit('promo:' + u.id, 30, 15); const { promo, ...x } = await quote(await one('select * from shops where id=$1', [u.shop_id]), b); return { ...x, promo: promo ? { code: promo.code, pct: promo.pct } : null } },
  async buy({ req, b }) {
    const u = await user(req, true); need(u.role === 'o', 'no', 403); limit('buy:' + u.id, 20, 60); const s = await one('select * from shops where id=$1', [u.shop_id]), x = await quote(s, b), acc = (await conf('plans')).pay || [];
    need(opened(s).length <= x.n, 'open'); need(acc.some(a => a.n + ' ' + a.no === b.bank), 'bank'); const ref = text(b.ref, 40, 'noref').toUpperCase();
    await q('insert into buys(id,shop_id,plan,n,list,pay,promo,bank,ref) values($1,$2,$3,$4,$5,$6,$7,$8,$9)', [rnd(), s.id, x.plan, x.n, x.list, x.pay, x.promo?.code || null, b.bank, ref]).catch(clash);
    await note(`${s.name} sent a payment`); return {};
  },
  async unbuy({ req }) { const u = await user(req, true); need(u.role === 'o', 'no', 403); await q("update buys set state='no',done=now() where shop_id=$1 and state='wait'", [u.shop_id]); return {} },
  async pass({ req, b }) {
    const u = await user(req); limit('pass:' + u.id, 10, 15); need(await right(b.cur, u.pw), 'wrong'); await q('update users set pw=$2 where id=$1', [u.id, await seal(passw(b.pass))]);
    await q('delete from sessions where user_id=$1 and token<>$2', [u.id, sha(cookie(req, 'fawz'))]); return {};
  }
};

// ---------- the portal of the person who runs FAWZ. It shows accounts, never sales or profit.
const setup = () => process.env.ADMIN_SETUP || '';
async function admin(req) { const t = cookie(req, 'fawz_admin'); need(t && await one('select 1 from admin_sessions where token=$1 and until>now()', [sha(t)]), 'signin', 401) }
const adminIn = async res => { const t = crypto.randomBytes(32).toString('base64url'); await q('insert into admin_sessions values($1,$2)', [sha(t), new Date(Date.now() + 14 * DAY)]); setCookie(res, 'fawz_admin', t, 14) };
const resetLink = async (id, c) => { const code = rnd(20); await q('delete from resets where user_id=$1', [id], c); await q('insert into resets values($1,$2,$3)', [sha(code), id, new Date(Date.now() + 3 * DAY)], c); return code };
const person = async id => { const u = await one('select u.*,s.name shop from users u join shops s on s.id=u.shop_id where u.id=$1 and not u.gone', [String(id)]); need(u, 'gone'); return u };
const ADMIN = {
  // the setup link works once. A new ADMIN_SETUP value makes a new link, for a forgotten password.
  async setup({ b, ip, res }) {
    limit('setup:' + ip, 10, 15); const s = setup(), a = await one('select * from admin');
    need(s.length >= 20 && crypto.timingSafeEqual(Buffer.from(sha(String(b.code))), Buffer.from(sha(s))) && a?.setup !== sha(s), 'link');
    const pw = await seal(passw(b.pass)); await q('insert into admin values(1,$1,$2) on conflict(id) do update set pw=$1,setup=$2', [pw, sha(s)]); await q('delete from admin_sessions'); await adminIn(res); return {};
  },
  async signin({ b, ip, res }) { need(!over('ad:' + ip, 6) && !over('ad', 40), 'wait', 429); if (!await right(b.pass, (await one('select pw from admin'))?.pw)) { hit('ad:' + ip, 15); hit('ad', 15); throw new Stop('wrong') } await adminIn(res); return {} },
  async signout({ req, res }) { await q('delete from admin_sessions where token=$1', [sha(cookie(req, 'fawz_admin') || '')]); setCookie(res, 'fawz_admin', '', 0); return {} },
  async state({ req }) {
    await admin(req); const ms = c => `(extract(epoch from ${c})*1000)::float8`;
    const [shops, people, asks, msgs, log, promos, buys, plans, S, bad] = await Promise.all([
      q(`select s.id,s.name,s.off,s.plan,s.places,${ms('s.until')} until,${ms('s.joined')} joined,${ms('s.last')} "last",(select count(*)::int from events e where e.shop_id=s.id and not void) records from shops s order by s.joined desc`),
      q('select id,shop_id,role,name n,phone,off,pw is not null ok from users where not gone order by made'),
      q(`select user_id id,${ms('at')} t from asks order by at`), q(`select id,shop_id "to",text,${ms('at')} t from msgs order by id desc limit 50`), q(`select s,${ms('at')} t from log order by id desc limit 12`),
      q('select code,name,pct,off from promos order by made desc'), q(`select b.id,shop_id shop,plan,n,list::float8 list,pay::float8 pay,promo,bank,ref,state,${ms('at')} t,${ms('done')} done from buys b order by at desc limit 500`), conf('plans'), conf('sms'), conf('smsbad')]);
    return { shops: shops.map(s => ({ ...s, owner: people.find(p => p.shop_id === s.id && p.role === 'o'), staff: people.filter(p => p.shop_id === s.id && p.role === 's') })), asks, msgs, log, promos, buys, plans, sms: { on: !!S.token, by: S.by || 'afro', from: S.from || '', sender: S.sender || '', bad: bad.t ? bad : null } };
  },
  async plans({ req, b }) { // prices for each plan and number of shops, a discount for each plan, and where shops pay
    await admin(req); const d = { price: {}, off: {}, pay: [] }, money = v => { const x = Number(v || 0); need(Number.isFinite(x) && x >= 0 && x < 1e7, 'price'); return Math.round(x) };
    for (const p in MONTHS) { d.price[p] = {}; for (const n of [1, 2, 3]) d.price[p][n] = money(obj(obj(b.price)[p])[n]); const o = Number(obj(b.off)[p] || 0); need(Number.isInteger(o) && o >= 0 && o <= 90, 'pct'); d.off[p] = o }
    need(Array.isArray(b.pay) && b.pay.length <= 6, 'bad'); d.pay = b.pay.map(a => ({ n: text(obj(a).n, 24, 'acc'), no: text(a.no, 30, 'acc'), who: text(a.who, 60, 'acc') })); await setConf('plans', d); return {};
  },
  async promo({ req, b }) {
    await admin(req); const name = text(b.name, 40, 'promoname'), code = String(b.code || '').trim().toUpperCase(), pct = Number(b.pct || 0); need(/^[A-Z0-9]{3,16}$/.test(code), 'promocode'); need(Number.isInteger(pct) && pct >= 0 && pct <= 90, 'pct');
    need((await q('insert into promos(code,name,pct) values($1,$2,$3) on conflict do nothing returning code', [code, name, pct])).length, 'promotaken'); return {};
  },
  async promooff({ req, b }) { await admin(req); await q('update promos set off=$2 where code=$1', [String(b.code), !!b.off]); return {} },
  async payment({ req, b }) { // a confirmed payment adds the time and gives the promo code its point
    await admin(req); return tx(async c => {
      const x = await one("select * from buys where id=$1 and state='wait' for update", [String(b.id)], c); need(x, 'gone'); await q('update buys set state=$2,done=now() where id=$1', [x.id, b.ok ? 'ok' : 'no'], c); const s = await one('select * from shops where id=$1 for update', [x.shop_id], c);
      if (b.ok) { const P = await conf('plans'); need(opened(s).length <= x.n, 'open'); await q('update shops set until=$2,plan=$3 where id=$1', [s.id, runs(s, x.plan, x.n, (p, i) => Number(P.price?.[p]?.[i]) || 0), { p: x.plan, n: x.n }], c) }
      await note(`${s.name}: payment ${b.ok ? 'confirmed' : 'refused'}`, c); return {};
    });
  },
  async days({ req, b }) { await admin(req); const n = Number(b.days); need(Number.isInteger(n) && n > 0 && n <= 366, 'days'); const s = await one("update shops set until=greatest(until,now())+$2*interval '1 day' where id=$1 returning name", [String(b.id), n]); need(s, 'gone'); await note(`${s.name} got ${n} free days`); return {} },
  async sms({ req, b }) { await admin(req); if (b.off) { await q("delete from settings where k in('sms','smsbad')"); return {} } const old = await conf('sms'), by = oneOf(b.by, ['afro', 'geez']), token = String(b.token || '').trim() || (old.by === by ? old.token : ''); need(token && token.length < 2000, 'token'); await setConf('sms', { by, token, from: String(b.from || '').trim().slice(0, 80), sender: String(b.sender || '').trim().slice(0, 20) }); await q("delete from settings where k='smsbad'"); return {} },
  async smstest({ req, b }) { await admin(req); need(await smsOn(), 'token'); limit('smstest', 10, 15); await sms(phone(b.phone), 'FAWZ: SMS is working.'); return {} },
  async add({ req, b }) {
    await admin(req); const o = text(b.own, 40, 'name'), p = phone(b.phone), sid = rnd(), id = rnd();
    const code = await tx(async c => { await q('insert into shops(id,name,banks) values($1,$2,$3)', [sid, '', JSON.stringify(BANKS)], c); await q(`insert into users(id,shop_id,role,name,phone) values($1,$2,'o',$3,$4)`, [id, sid, o, p], c); await note(`You added ${o}`, c); return resetLink(id, c) }).catch(clash); return { id, code };
  },
  async reset({ req, b }) { await admin(req); const u = await person(b.id); need(u.pw || u.role === 'o', 'invite'); const code = await resetLink(u.id); await q('delete from asks where user_id=$1', [u.id]); await note(`You made a new password link for ${u.name}`); return { code } },
  async block({ req, b }) { await admin(req); const u = await person(b.id); await q('update users set off=$2 where id=$1', [u.id, !!b.off]); if (b.off) await q('delete from sessions where user_id=$1', [u.id]); await note(`${u.name} was ${b.off ? 'blocked' : 'unblocked'}`); return {} },
  async pause({ req, b }) { await admin(req); const s = await one('update shops set off=$2 where id=$1 returning name', [String(b.id), !!b.off]); need(s, 'gone'); await note(`${s.name} ${b.off ? 'was paused' : 'is open again'}`); return {} },
  async msg({ req, b }) { await admin(req); const to = b.to === 'all' ? null : String(b.to); if (to) need(await one('select 1 from shops where id=$1', [to]), 'gone'); await q('insert into msgs(shop_id,text) values($1,$2)', [to, text(b.text, 400, 'bad')]); await note('You sent a message'); return {} },
  async unmsg({ req, b }) { await admin(req); await q('delete from msgs where id=$1', [Number(b.id) || 0]); return {} }
};

// ---------- files
const FILES = {}, VER = fs.readFileSync(new URL('./dist/index.html', import.meta.url), 'utf8').match(/const VER='(\w+)'/)[1]; // phones with an older page load this one
const put = (path, file, type, also = '') => { // also = a page this one may turn into
  const body = fs.readFileSync(new URL('./dist/' + file, import.meta.url)), h = { 'Content-Type': type, 'Cache-Control': type.startsWith('image') ? 'public, max-age=86400' : 'no-cache', ETag: `"${sha(body).slice(0, 20)}"` };
  if (type.startsWith('text/html')) { // only the page's own script may run
    const s = [...(body + (also && fs.readFileSync(new URL('./dist/' + also, import.meta.url)))).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
    h['Content-Security-Policy'] = `default-src 'none'; script-src ${s}; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
  }
  FILES[path] = { body, h };
};
const HTML = 'text/html; charset=utf-8';
put('/app', 'index.html', HTML); FILES['/app'].h['X-Fawz'] = 'app'; put('/', 'site.html', HTML, 'index.html'); put('/website', 'site.html', HTML, 'index.html'); for (const f of ['/app', '/']) FILES[f].h.Vary = 'Cookie, User-Agent';
for (const f of fs.readdirSync(new URL('./dist/img/', import.meta.url))) put('/img/' + f, 'img/' + f, 'image/webp');
// at / a visitor sees the website, and a phone with an account, or the Android app, sees FAWZ
const page = (path, req) => path === '/' && (/(?:^|;\s*)fawz=\w/.test(req.headers.cookie || '') || /FAWZ-Android/.test(req.headers['user-agent'] || '')) ? '/app' : path;
 put('/portal', 'portal.html', 'text/html; charset=utf-8'); put('/sw.js', 'sw.js', 'text/javascript'); put('/manifest.json', 'manifest.json', 'application/manifest+json'); put('/icon.png', 'icon.png', 'image/png'); put('/fawz.apk', 'fawz.apk', 'application/vnd.android.package-archive');
FILES['/fawz.apk'].h['Content-Disposition'] = 'attachment; filename="FAWZ.apk"';
// lets the Android app open invitation links. The fingerprint is the public side of the app's signing key.
FILES['/.well-known/assetlinks.json'] = { h: { 'Content-Type': 'application/json', ETag: '"links-1"' }, body: JSON.stringify([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'et.hayattech.fawz', sha256_cert_fingerprints: ['8d050bf343b9e202201195c6ca50c34077701014e540f27af5ebcd25a2461a8a'.toUpperCase().match(/../g).join(':')] } }]) };

const body = req => new Promise((ok, no) => { let n = 0; const a = []; req.on('data', d => { n += d.length; if (n > 6e6) { no(new Stop('big', 413)); req.destroy() } else a.push(d) }); req.on('end', () => { try { ok(obj(JSON.parse(Buffer.concat(a).toString() || '{}'))) } catch { no(new Stop('bad')) } }); req.on('error', no) });
const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname.replace(/(.)\/$/, '$1');
  const send = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)) };
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); if (LIVE) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  try {
    if (path === '/health') { await q('select 1'); return send(200, { ok: true }) }
    const m = path.match(/^\/(api|admin)\/([a-z]+)$/);
    if (m) {
      const T = m[1] === 'api' ? API : ADMIN; need(Object.hasOwn(T, m[2]), 'none', 404); need(req.method === 'POST', 'method', 405);
      need((req.headers['content-type'] || '').startsWith('application/json'), 'bad'); // another site cannot send this without asking first
      const o = req.headers.origin; need(!o || new URL(o).host === req.headers.host, 'bad', 403);
      const ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress);
      return send(200, await T[m[2]]({ req, res, ip, b: await body(req) }));
    }
    const f = FILES[page(path, req)]; if (!f || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found') }
    if (req.headers['if-none-match'] === f.h.ETag) { res.writeHead(304, f.h); return res.end() }
    res.writeHead(200, f.h); res.end(req.method === 'HEAD' ? '' : f.body);
  } catch (e) {
    if (!(e instanceof Stop)) console.error(path, e);
    if (!res.headersSent) send(e instanceof Stop ? e.status : 500, { e: e instanceof Stop ? e.code : 'server' });
  }
});
for (let n = 1; ; n++) try { await db.query(fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')); break } catch (e) { console.error('waiting for the database:', e.message); if (n > 20) process.exit(1); await new Promise(r => setTimeout(r, 3000)) }
setInterval(() => db.query('delete from sessions where until<now(); delete from admin_sessions where until<now(); delete from resets where until<now(); delete from codes where until<now()').catch(() => {}), 36e5).unref();
// MIKE, the owner's assistant, reads these four totals from the server log every hour. Only counts: never a name, a phone, a sale or a rent
const totals = async () => { try { const [t] = await q(`select (select count(*)::int from shops where not off) customers,(select count(*)::int from shops where joined>now()-interval '7 days') new7d,
  (select count(*)::int from buys where state='wait') waiting,(select count(*)::int from shops where not off and until between now() and now()+interval '7 days') ending7d`); console.log('mike.totals ' + JSON.stringify(t)) } catch (e) { console.error('mike.totals', e.message) } };
totals(); setInterval(totals, 36e5).unref();
server.listen(PORT, () => console.log('FAWZ is running on', PORT));
process.on('SIGTERM', () => server.close(() => db.end().then(() => process.exit(0))));
