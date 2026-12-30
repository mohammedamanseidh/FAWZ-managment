// Takes the phone pictures on the website from the sample shop: node build.js sample && node tools/shots.cjs
const { chromium } = require('/opt/node-tools/node_modules/playwright'), { execFileSync } = require('child_process'), path = require('path'), root = path.join(__dirname, '..');
(async () => {
  const b = await chromium.launch();
  await Promise.all(['en', 'am'].map(async lang => {
    const p = await (await b.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, timezoneId: 'Africa/Nairobi', reducedMotion: 'reduce' })).newPage(); p.setDefaultTimeout(5000);
    await p.goto('file://' + root + '/dist/sample.html'); await p.evaluate(l => localStorage.setItem('fawz-lang', JSON.stringify(l)), lang); await p.reload(); await p.waitForTimeout(400); await p.click('#intro'); await p.waitForTimeout(500);
    if (await p.$('#fAuth')) { await p.click('[data-a=fill][data-v=o]'); await p.waitForTimeout(400) }
    await p.addStyleTag({ content: '#viewas{display:none!important}#shell{border-radius:0!important}' });
    const s = async n => { await p.waitForTimeout(250); await p.screenshot({ path: `/tmp/site-${n}-${lang}.png` }); execFileSync('python3', ['-c', `from PIL import Image;Image.open('/tmp/site-${n}-${lang}.png').resize((640,1351)).save('${root}/web/img/${n}-${lang}.webp',quality=80)`]) }, A = (a, v) => p.click(`[data-a="${a}"][data-v="${v}"] >> visible=true`);
    await A('tab', 'home'); await s('all'); await A('at', '1'); await s('bole'); await A('at', '2'); await s('merkato'); await A('at', ''); await A('tab', 'store'); await s('store'); await A('tab', 'report'); await s('report'); await A('tab', 'chat'); await p.click('[data-a=talk]').catch(() => {}); await s('chat');
  })); await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1) });
