// Checks the server's rules. Needs a running server on an empty database:
//   DATABASE_URL=... ADMIN_SETUP=<code> npm start, then ADMIN_SETUP=<code> npm test
import assert from 'node:assert/strict';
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
for (let i = 0; i < 9; i++) r = await anon('/api/signin', { phone: pX, pass: 'guess-' + i }); assert.equal(r.err, 'wait'); say('guessing passwords is stopped');
console.log('all checks passed');
