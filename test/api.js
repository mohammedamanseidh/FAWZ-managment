// Checks the server's rules. Needs a running server on an empty database:
//   DATABASE_URL=... ADMIN_SETUP=<code> SMS_BASE=http://localhost:3999 npm start, then DATABASE_URL=... ADMIN_SETUP=<code> npm test
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import pg from 'pg';
const AT = process.env.AT || 'http://localhost:3000', W = 'https://example.invalid';
const client = () => { let jar = ''; return async (p, b = {}, h = {}) => { const r = await fetch(AT + p, { method: 'POST', headers: { 'content-type': 'application/json', cookie: jar, ...h }, body: JSON.stringify(b) }); const c = r.headers.getSetCookie(); if (c.length) jar = c.map(x => x.split(';')[0]).join('; '); const j = await r.json(); return r.ok ? j : { err: j.e, status: r.status } } };
let n = 0; const id = () => 'test' + (++n), t = () => Date.now(), ev = e => ({ op: 'ev', e: { i: id(), t: t(), ...e } }), say = m => console.log('ok  ' + m);
const own = client(), staff = client(), other = client(), anon = client(), boss = client(), pass = 'long-pass-1';
const num = () => '09' + String(Math.floor(1e7 + Math.random() * 8e7));
const pO = num(), pS = num(), pX = num();

assert.equal((await own('/api/signup', { name: 'Hana', shop: 'One', phone: pO, pass: 'short' })).err, 'short');
assert.equal((await own('/api/signup', { name: 'Hana', shop: 'One', phone: pO, pass })).id, 'o');
assert.equal((await other('/api/signup', { name: 'Omar', shop: 'Two', phone: pO, pass })).err, 'taken');
assert.equal((await other('/api/signup', { name: 'Omar', shop: 'Two', phone: pX, pass })).id, 'o'); say('owners sign up, one account for one phone number');
assert.equal((await anon('/api/sync')).status, 401); assert.equal((await own('/api/sync', {}, { origin: W })).status, 403); say('no records without signing in, or from another site');

let r = await own('/api/sync', { since: 0, ops: [{ op: 'good', k: 'soap', d: { n: 'Soap' } }, ev({ k: 'in', g: 'soap', ctn: 2, ppc: 10, cost: 777, price: 90, date: '2026-01-02' }), ev({ k: 'move', g: 'soap', q: 10 }), ev({ k: 'exp', n: 'Rent', amt: 4321 })] });
assert.deepEqual(r.bad, []); assert.equal(r.ev.length, 3);
await own('/api/invite', { n: 'Sara', phone: pS }); r = await own('/api/sync', { since: 0 }); const code = r.meta.staff[0].code; assert.ok(code);
assert.equal((await staff('/api/signin', { phone: pS, pass })).err, 'wrong');
assert.equal((await staff('/api/link', { code })).shop, 'One'); assert.ok((await staff('/api/join', { code, name: 'Sara', phone: pS, pass })).uid);
assert.equal((await anon('/api/join', { code, name: 'Eve', phone: num(), pass })).err, 'link'); say('an invitation works once');

r = await staff('/api/sync', { since: 0 }); const raw = JSON.stringify(r);
assert.ok(!raw.includes('777') && !raw.includes('4321') && !raw.includes(pO) && !raw.includes('Rent')); assert.equal(r.ev.length, 2); say('staff do not receive buying prices, expenses or the owner’s number');
r = await staff('/api/sync', { since: r.rev, ops: [ev({ k: 'in', g: 'soap', ctn: 1, ppc: 10, cost: 5, date: '2026-01-02' }), ev({ k: 'price', g: 'soap', price: 1 }), ev({ k: 'exp', n: 'x', amt: 1 }), { op: 'banks', banks: [] }, { op: 'shop', n: 'Mine' }, { op: 'good', k: 'soap', d: { n: 'x' } }] });
assert.deepEqual(r.bad.map(b => b.why), Array(6).fill('no')); assert.equal((await staff('/api/invite', { n: 'a', phone: num() })).err, 'no'); say('staff cannot do what belongs to the owner');

const [a, b] = await Promise.all([own, staff].map(c => c('/api/sync', { since: 0, ops: [ev({ k: 'sale', g: 'soap', q: 7, total: 630, pay: 'cash' })] })));
assert.equal(a.bad.length + b.bad.length, 1); assert.equal([...a.bad, ...b.bad][0].why, 'stock'); say('two phones cannot both sell the same last pieces');
const sale = ev({ k: 'sale', g: 'soap', q: 1, total: 90, pay: 'credit', cust: 'Ali' });
await staff('/api/sync', { ops: [sale] }); r = await staff('/api/sync', { ops: [sale] }); assert.equal(r.ev.filter(e => e.i === sale.e.i).length, 1); say('a record sent twice is saved once');
r = await staff('/api/sync', { ops: [ev({ k: 'paid', cust: 'Ali', amt: 500 }), ev({ k: 'hand', amt: 9999 }), ev({ k: 'sale', g: 'soap', q: 1, total: 9, pay: 'bank', bank: 'NoBank' }), ev({ k: 'sale', g: 'soap', q: -1, total: 9, pay: 'cash' }), ev({ k: 'constructor' })] });
assert.deepEqual(r.bad.map(x => x.why), ['owes', 'cash', 'bad', 'bad', 'bad']); say('impossible records are refused');
r = await own('/api/sync', { ops: [{ op: 'void', i: sale.e.i }] }); assert.equal(r.bad[0].why, 'late'); r = await staff('/api/sync', { ops: [{ op: 'void', i: sale.e.i }] }); assert.deepEqual(r.bad, []);
r = await own('/api/sync', { since: r.rev - 1 }); assert.deepEqual(r.gone, [sale.e.i]); say('undo reaches the other phone');
r = await staff('/api/sync', { since: r.rev, ops: [{ op: 'chat', m: { i: id(), t: t(), text: 'Good evening' } }] }); r = await own('/api/sync', { since: r.rev - 1 }); assert.equal(r.chat[0].text, 'Good evening');
r = await other('/api/sync', { since: 0, ops: [ev({ k: 'sale', g: 'soap', q: 1, total: 9, pay: 'cash' })] }); assert.equal(r.bad[0].why, 'stock'); assert.equal(r.ev.length + r.goods.length + r.chat.length + r.meta.staff.length, 0); say('chat works, and another shop sees and touches nothing of it');

assert.equal((await boss('/admin/state')).status, 401); assert.equal((await own('/admin/state')).status, 401);
assert.equal((await boss('/admin/setup', { code: 'wrong', pass })).err, 'link'); assert.deepEqual(await boss('/admin/setup', { code: process.env.ADMIN_SETUP, pass: 'portal-pass' }), {});
assert.equal((await anon('/admin/setup', { code: process.env.ADMIN_SETUP, pass })).err, 'link'); say('the portal is closed to others, and its setup link works once');
await anon('/api/forgot', { phone: pS }); let s = await boss('/admin/state'); const one = s.shops.find(x => x.owner.phone === pO), sid = one.staff[0].id;
assert.ok(s.asks.some(x => x.id === sid)); assert.ok(!/777|4321|"pw"|"code"/.test(JSON.stringify(s))); say('the portal sees who asked for a password, but no sales or passwords');
const link = (await boss('/admin/reset', { id: sid })).code; assert.equal((await anon('/api/link', { code: link })).kind, 'reset'); await anon('/api/join', { code: link, pass: 'another-pass' });
assert.equal((await staff('/api/sync')).status, 401); assert.equal((await staff('/api/signin', { phone: pS, pass })).err, 'wrong'); assert.ok((await staff('/api/signin', { phone: '+251' + pS.slice(1), pass: 'another-pass' })).uid); say('a new password works, the old one and old sign-ins stop');
await boss('/admin/pause', { id: one.id, off: true }); assert.equal((await own('/api/sync')).err, 'paused'); await boss('/admin/pause', { id: one.id, off: false }); assert.ok((await own('/api/sync')).rev);
await boss('/admin/block', { id: sid, off: true }); assert.equal((await staff('/api/sync')).status, 401); assert.equal((await staff('/api/signin', { phone: pS, pass: 'another-pass' })).err, 'blocked'); await boss('/admin/block', { id: sid, off: false }); say('pause and block work, and can be taken back');
await staff('/api/signin', { phone: pS, pass: 'another-pass' }); await own('/api/unstaff', { id: sid }); assert.equal((await staff('/api/sync')).status, 401); say('a removed staff member is out at once');
const pN = num(), made = client(); r = await boss('/admin/add', { own: 'Lulit', phone: pN }); assert.equal((await made('/api/link', { code: r.code })).shop, ''); assert.equal((await made('/api/join', { code: r.code, pass })).err, 'shop');
assert.equal((await made('/api/join', { code: r.code, pass, shop: 'Lulit Shop' })).id, 'o'); assert.equal((await made('/api/sync')).meta.shop, 'Lulit Shop'); say('an owner added in the portal writes the shop name');
// ---- several shops around one store
const big = client(), m1 = client(), m2 = client(), pB = num(), p1 = num(), p2 = num(), many = async (c, ...ops) => c('/api/sync', { since: 0, ops }), why = x => x.bad.map(b => b.why);
await big('/api/signup', { name: 'Zed', shop: 'Zed', phone: pB, pass }); r = await big('/api/place', { do: 'add', n: 'Piassa', first: 'Bole' }); assert.equal(r.id, '2'); assert.equal((await big('/api/place', { do: 'add', n: 'Three' })).id, '3'); assert.equal((await big('/api/place', { do: 'add', n: 'Four' })).err, 'three');
await many(big, { op: 'good', k: 'soap', d: { n: 'Soap' } }, ev({ k: 'in', g: 'soap', ctn: 10, ppc: 10, cost: 100, price: 20, date: '2026-01-02' }), ev({ k: 'move', g: 'soap', q: 30, sh: '1' }), ev({ k: 'move', g: 'soap', q: 20, sh: '2' }));
await big('/api/invite', { n: 'Ann', phone: p1, sh: '1' }); await big('/api/invite', { n: 'Ben', phone: p2, sh: '2' }); assert.equal((await big('/api/invite', { n: 'C', phone: num(), sh: '9' })).err, 'bad'); r = await many(big);
const [s1, s2] = r.meta.staff; await m1('/api/join', { code: s1.code, name: 'Ann', phone: p1, pass }); await m2('/api/join', { code: s2.code, name: 'Ben', phone: p2, pass });
assert.deepEqual(why(await many(m1, ev({ k: 'sale', g: 'soap', q: 31, total: 1, pay: 'cash' }), ev({ k: 'sale', g: 'soap', q: 5, total: 100, pay: 'cash', sh: '2' }), ev({ k: 'sale', g: 'soap', q: 5, total: 101, pay: 'cash' }))), ['stock', 'bad']);
assert.deepEqual(why(await many(m2, ev({ k: 'sale', g: 'soap', q: 21, total: 1, pay: 'cash' }), ev({ k: 'sale', g: 'soap', q: 2, total: 8765, pay: 'cash' }), ev({ k: 'sale', g: 'soap', q: 10, total: 4343, pay: 'cash', from: 'store' }), ev({ k: 'hand', amt: 99999 }))), ['stock', 'cash']); say('each shop has its own goods and cash, the store is shared');
r = await many(m1); assert.ok(!/8765|4343|Piassa|Ben/.test(JSON.stringify(r))); assert.ok(r.ev.some(e => e.from === 'store' && e.q === 10 && e.total === 0)); assert.deepEqual(r.meta.places.map(p => p.id), ['1']); say('staff do not see what another shop sold');
await many(big, { op: 'chat', m: { i: id(), t: t(), text: 'for-ann', w: s1.id } }, { op: 'chat', m: { i: id(), t: t(), text: 'for-ben', w: s2.id } }); await many(m1, { op: 'chat', m: { i: id(), t: t(), text: 'from-ann', w: s2.id } });
assert.deepEqual((await many(m1)).chat.map(c => c.text), ['for-ann', 'from-ann']); assert.deepEqual((await many(m2)).chat.map(c => c.text), ['for-ben']); assert.equal((await many(big)).chat.length, 3); assert.deepEqual(why(await many(big, { op: 'chat', m: { i: id(), t: t(), text: 'x', w: sid } })), ['bad']); say('every staff member has a private chat with the owner');
let rev = (await many(m2)).rev; assert.equal((await big('/api/place', { do: 'close', id: '2' })).err, 'staff'); assert.equal((await m2('/api/move', { id: s2.id, sh: '1' })).err, 'no'); await big('/api/move', { id: s2.id, sh: '1' }); r = await m2('/api/sync', { since: rev }); assert.equal(r.since, 0); assert.ok(!/8765/.test(JSON.stringify(r.ev))); say('a staff member can go to another shop');
assert.ok((await big('/api/place', { do: 'close', id: '2' })).id); r = await many(big); assert.ok(r.ev.some(e => e.k === 'move' && e.q === -18 && e.sh === '2')); assert.ok(r.ev.some(e => e.k === 'hand' && e.amt === 13108)); assert.deepEqual(why(await many(big, ev({ k: 'move', g: 'soap', q: 1, sh: '2' }))), ['bad']); say('closing a shop sends its goods back to the store');

// ---- subscription
s = await boss('/admin/state'); const zed = s.shops.find(x => x.name === 'Zed'); assert.ok(Math.abs(zed.until - Date.now() - 30 * 864e5) < 6e4); say('a new account gets 30 free days');
assert.equal((await big('/api/quote', { n: 2, plan: 'year' })).err, 'price'); assert.equal((await m1('/api/plans')).err, 'no'); assert.equal((await boss('/admin/plans', { price: { month: { 1: 'x' } }, pay: [] })).err, 'price');
await boss('/admin/plans', { price: { month: { 1: 500, 2: 800, 3: 1000 }, half: { 1: 2700, 2: 4300, 3: 5400 }, year: { 1: 5000, 2: 8000, 3: 10000 } }, off: { year: 20 }, pay: [{ n: 'Bank', no: '1000', who: 'Hayat' }] });
assert.equal((await boss('/admin/promo', { name: 'Sara', code: 'a b' })).err, 'promocode'); await boss('/admin/promo', { name: 'Sara', code: 'sara10', pct: 10 }); assert.equal((await boss('/admin/promo', { name: 'S', code: 'SARA10' })).err, 'promotaken'); assert.equal((await big('/api/quote', { n: 2, plan: 'year', promo: 'NOPE' })).err, 'promo');
r = await big('/api/quote', { n: 2, plan: 'year', promo: 'Sara10' }); assert.deepEqual([r.list, r.sale, r.pay], [8000, 6400, 5760]); const buy = { n: 2, plan: 'year', promo: 'sara10', bank: 'Bank 1000', ref: 'FT1' };
assert.equal((await big('/api/buy', { ...buy, n: 1 })).err, 'open'); assert.equal((await big('/api/buy', { ...buy, ref: ' ' })).err, 'noref'); assert.equal((await big('/api/buy', { ...buy, bank: 'Else 1' })).err, 'bank'); assert.deepEqual(await big('/api/buy', buy), {}); assert.equal((await big('/api/buy', { ...buy, ref: 'FT2' })).err, 'waiting'); assert.equal((await other('/api/buy', { n: 1, plan: 'month', bank: 'Bank 1000', ref: 'ft1' })).err, 'ref'); say('prices by number of shops, discount and promo code add up, a payment is sent once');
s = await boss('/admin/state'); const w = s.buys.find(x => x.state === 'wait'); assert.deepEqual([w.pay, w.ref, w.promo], [5760, 'FT1', 'SARA10']); await boss('/admin/payment', { id: w.id, ok: true }); assert.equal((await boss('/admin/payment', { id: w.id, ok: true })).err, 'gone');
r = await big('/api/plans'); assert.deepEqual(r.plan, { p: 'year', n: 2 }); assert.ok(r.until > Date.now() + 390 * 864e5); assert.equal((await boss('/admin/state')).buys.filter(x => x.promo === 'SARA10' && x.state === 'ok').length, 1); assert.equal((await big('/api/place', { do: 'add', n: 'More' })).err, 'slots'); say('a confirmed payment adds the time once and gives the promo code a point');
r = await big('/api/quote', { n: 3, plan: 'month' }); const was = (await big('/api/plans')).until - Date.now(); assert.ok(Math.abs(r.until - Date.now() - was * .8) < 32 * 864e5 && r.until - Date.now() < was); say('time left is worth fewer days with more shops');
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect(); await db.query("update shops set until=now()-interval '1 minute' where id=$1", [zed.id]);
assert.equal((await big('/api/sync')).err, 'ended'); assert.equal((await m1('/api/sync')).status, 402); assert.equal((await big('/api/invite', { n: 'a', phone: num() })).err, 'ended'); assert.equal((await big('/api/plans')).open, 2); await boss('/admin/days', { id: zed.id, days: 5 }); assert.ok((await m1('/api/sync')).rev); say('when the time ends only buying is open, and staff never buy');

// ---- codes by SMS, against a stand-in for the SMS service
const got = []; let works = true; const gate = http.createServer((q, a) => { let d = ''; q.on('data', x => d += x); q.on('end', () => { got.push({ url: q.url, auth: q.headers.authorization, d }); a.end(JSON.stringify(works ? { acknowledge: 'success', error: false } : { acknowledge: 'error', message: 'no balance' })) }) }).listen(3999);
const last = () => got.at(-1).d.match(/FAWZ(?::|%3A)[ +](\d{6})/)[1], neu = client(), pW = num(), up = { name: 'New', shop: 'New', phone: pW, pass };
assert.deepEqual(await neu('/api/code', { phone: pW, kind: 'up' }), { sms: false }); assert.equal((await boss('/admin/sms', { by: 'afro' })).err, 'token'); await boss('/admin/sms', { by: 'afro', token: 'secret-token', sender: 'FAWZ' }); assert.ok(!JSON.stringify(await boss('/admin/state')).includes('secret-token'));
assert.deepEqual(await neu('/api/code', { phone: pW, kind: 'up' }), { sms: true }); let c6 = last(); assert.equal(got.at(-1).auth, 'Bearer secret-token'); assert.equal(JSON.parse(got.at(-1).d).to, '+251' + pW.slice(1));
assert.equal((await neu('/api/signup', up)).err, 'code'); assert.equal((await neu('/api/signup', { ...up, code: c6 === '111111' ? '222222' : '111111' })).err, 'code'); assert.equal((await neu('/api/signup', { ...up, phone: num(), code: c6 })).err, 'code'); assert.equal((await neu('/api/signup', { ...up, code: c6 })).id, 'o'); assert.equal((await neu('/api/code', { phone: pW, kind: 'up' })).err, 'taken'); say('an account opens only with the code sent to that number');
const pV = num(); await anon('/api/code', { phone: pV, kind: 'up' }); c6 = last(); for (let i = 0; i < 5; i++) await anon('/api/signup', { ...up, phone: pV, code: '00000' + i }); assert.equal((await anon('/api/signup', { ...up, phone: pV, code: c6 })).err, 'code'); say('a code stops after five wrong tries');
await neu('/api/invite', { n: 'Kid', phone: num() }); const inv = (await neu('/api/sync')).meta.staff[0], kid = client(); assert.equal((await kid('/api/code', { phone: inv.phone, kind: 'join', link: 'aaaaaaaaaa' })).err, 'link'); await kid('/api/code', { phone: inv.phone, kind: 'join', link: inv.code }); assert.equal((await kid('/api/join', { code: inv.code, name: 'Kid', phone: inv.phone, pass })).err, 'code'); assert.ok((await kid('/api/join', { code: inv.code, name: 'Kid', phone: inv.phone, pass, sms: last() })).uid);
const sent = got.length; assert.deepEqual(await anon('/api/forgot', { phone: num() }), { sms: true }); assert.equal(got.length, sent); await anon('/api/forgot', { phone: pW }); r = await anon('/api/check', { phone: pW, code: last() }); assert.equal((await anon('/api/link', { code: r.code })).kind, 'reset'); say('staff prove their number too, and a forgotten password uses a code');
await boss('/admin/sms', { by: 'geez', token: 'gz' }); await boss('/admin/smstest', { phone: pW }); assert.equal(got.at(-1).url, '/sms/send'); assert.equal(new URLSearchParams(got.at(-1).d).get('phone'), '251' + pW.slice(1)); works = false; assert.equal((await boss('/admin/smstest', { phone: pW })).err, 'sms'); assert.equal((await boss('/admin/state')).sms.bad.why, 'no balance'); await boss('/admin/sms', { off: true }); assert.equal((await boss('/admin/state')).sms.on, false); gate.close(); await db.end(); say('both SMS services are called as they ask, and the portal shows a failure');
// ---- notifications to the owner's phone when the staff sell, against a stand-in for the push service
const pushed = []; let alive = true; const post = http.createServer((q, a) => { const d = []; q.on('data', x => d.push(x)); q.on('end', () => { pushed.push({ h: q.headers, n: Buffer.concat(d).length }); a.statusCode = alive ? 201 : 410; a.end() }) }).listen(3998);
const ec = crypto.createECDH('prime256v1'), sub = { endpoint: 'http://localhost:3998/x', keys: { p256dh: ec.generateKeys('base64url'), auth: crypto.randomBytes(16).toString('base64url') } }, soon = () => new Promise(r => setTimeout(r, 400));
assert.equal((await m1('/api/push', { sub })).err, 'no'); assert.equal((await big('/api/push', { sub: { ...sub, endpoint: 'https://example.com/x' } })).err, 'bad'); assert.ok((await big('/api/pushkey')).key); await big('/api/push', { sub, lang: 'en' });
rev = (await big('/api/alerts', { since: -1 })).rev; assert.equal((await big('/api/alerts', { since: rev })).n, undefined); assert.equal((await m1('/api/alerts', { since: 0 })).err, 'no');
await many(big, ev({ k: 'sale', g: 'soap', q: 1, total: 20, pay: 'cash', sh: '1' })); await soon(); assert.equal(pushed.length, 0); await many(m1, ev({ k: 'sale', g: 'soap', q: 2, total: 40, pay: 'cash' })); await soon(); assert.equal(pushed.length, 1); assert.equal(pushed[0].h['content-encoding'], 'aes128gcm'); assert.match(pushed[0].h.authorization, /^vapid /);
r = await big('/api/alerts', { since: rev }); assert.deepEqual([r.n, r.title, r.body], [1, 'Ann sold 2 pieces of Soap', '40 birr, Bole']); alive = false; await many(m1, ev({ k: 'sale', g: 'soap', q: 1, total: 20, pay: 'cash' })); await soon(); await many(m1, ev({ k: 'sale', g: 'soap', q: 1, total: 20, pay: 'cash' })); await soon(); assert.equal(pushed.length, 2);
assert.equal((await big('/api/alerts', { since: rev })).title, '3 new sales, 80 birr'); post.close(); say('the owner is told of staff sales, not of their own, and a dead phone is forgotten');
for (let i = 0; i < 9; i++) r = await anon('/api/signin', { phone: pX, pass: 'guess-' + i }); assert.equal(r.err, 'wait'); say('guessing passwords is stopped');
console.log('all checks passed');
