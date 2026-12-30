// Puts the app and the portal together as single pages in dist/.
// `node build.js sample` makes the sample-only page instead, which needs no server.
import fs from 'node:fs';
import crypto from 'node:crypto';
const R = f => fs.readFileSync(new URL('./' + f, import.meta.url), 'utf8'), sample = process.argv[2] === 'sample';
const am = Object.fromEntries(R('web/am.txt').split('\n').filter(l => l.includes('|')).map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)] }));
const online = R('web/online.js'), app = R('web/app.js').replace('/*ONLINE*/', () => sample ? '' : online);
const used = [...(app + online).matchAll(/\bt\('((?:[^'\\])+)'/g)].map(m => m[1]).concat([...online.split('const WHY=')[1].split('};')[0].matchAll(/:'([^']+)'/g)].map(m => m[1]));
const miss = [...new Set(used)].filter(u => !(u in am)); if (miss.length) console.log('No Amharic yet:\n' + miss.join('\n'));
const flag = sample ? "const ON=false,netBar=()=>'',news=()=>'',getApp=()=>false,APP=null,subRow=()=>'',due=()=>'',subPage=()=>'',alertCard=()=>'',clock=()=>Date.now();\n" : "const ON=true,APP=window.FawzApp||null,getApp=()=>!APP&&/Android/.test(navigator.userAgent);\n";
const about = sample ? '<meta name="claude:search" content="FAWZ, a store and shop manager for phones, in white and blue. The owner registers goods by the carton, sends them from store to shop, and sees what sold, what is left, profit per item, suggestions and a monthly report. Staff sell and chat. English and Amharic, running on a sample shop, with an empty shop to fill in.">\n' : '<link rel="manifest" href="/manifest.json">\n<link rel="icon" href="/icon.png">\n<link rel="apple-touch-icon" href="/icon.png">\n';
const fonts = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=Noto+Sans+Ethiopic:wght@400;500;600;700&display=swap">\n';
const page = (title, headTags, css, html, js) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>${title}</title>
${headTags}<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0a2f8c">
${fonts}<style>
${css}</style></head><body>
${html}
<script>
{
${js}}
</script></body></html>`;
fs.mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
const out = (f, s) => fs.writeFileSync(new URL('./dist/' + f, import.meta.url), s);
const VER = crypto.createHash('sha256').update(R('web/style.css') + R('web/data.js') + R('web/art.js') + app + JSON.stringify(am)).digest('hex').slice(0, 12);
const js = (sample ? '' : `const VER='${VER}';\n`) + flag + 'const AM=' + JSON.stringify(am, null, 0) + ';\n' + R('web/data.js') + R('web/art.js') + app;
out(sample ? 'sample.html' : 'index.html', page('FAWZ shop manager', about, R('web/style.css'), '<div id="shell"><div class="viewas" id="viewas"></div><div id="app"></div></div>', js));
if (!sample) {
  const L = R('web/art.js'), i = L.indexOf('const LOGO='), art = L.slice(i, L.indexOf('];', i) + 2) + '\n' + L.split('\n').filter(l => /^const (ICON|I|MARK)=/.test(l)).join('\n') + '\n';
  out('portal.html', page('FAWZ portal', '<meta name="robots" content="noindex">\n<link rel="icon" href="/icon.png">\n', R('portal/style.css'), '<div id="app"></div>', art + R('portal/app.js')));
  // the website. [[English|Amharic]] holds both languages, the page shows one
  const two = (e, a) => `<span class="en">${e}</span><span class="am" lang="am">${a}</span>`, val = (n, f) => f.match(new RegExp('^const ' + n + '=.*$', 'm'))[0];
  const site = R('web/site.html').replaceAll('{{MARK}}', '{{LOGO}}').replace('{{COUNT}}', [1, 2, 3].map(n => `<button type="button" data-k="${n}" aria-pressed="${n === 1}">${two(n + (n > 1 ? ' shops' : ' shop'), n + (n > 1 ? ' ሱቆች' : ' ሱቅ'))}</button>`).join(''))
    .replace(/\{\{IMG:(\w+)\|([^|}]+)\|([^}]+)\}\}/g, (m, k, e, a) => `<img class="en" src="/img/${k}-en.webp" alt="${e}" width="640" height="1351" loading="lazy"><img class="am" src="/img/${k}-am.webp" alt="${a}" width="640" height="1351" loading="lazy">`).replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, (m, e, a) => two(e, a));
  const mark = Function(L.slice(i, L.indexOf('];', i) + 2) + val('MARK', L) + ';return MARK')();
  out('site.html', page('FAWZ, store and shop manager', '<meta name="description" content="FAWZ shows shop owners what is in the store, what is in the shop, what sold today and what it earned. Up to 3 shops, staff on their own phones, English and Amharic. The first month is free.">\n<link rel="manifest" href="/manifest.json">\n<link rel="icon" href="/icon.png">\n<link rel="apple-touch-icon" href="/icon.png">\n', R('web/site.css'), site.replaceAll('{{LOGO}}', mark), val('STORE', L) + '\n' + val('SHOP', L) + '\n' + R('web/site.js')));
  fs.cpSync(new URL('./web/img/', import.meta.url), new URL('./dist/img/', import.meta.url), { recursive: true });
  fs.copyFileSync(new URL('./android/fawz.apk', import.meta.url), new URL('./dist/fawz.apk', import.meta.url));
  for (const f of ['sw.js', 'manifest.json', 'icon.png']) fs.copyFileSync(new URL('./web/' + f, import.meta.url), new URL('./dist/' + f, import.meta.url));
}
