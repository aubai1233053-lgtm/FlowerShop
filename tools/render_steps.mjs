// Homepage steps 2 and 3, drawn with the studio's own engine in a headless Edge or Chrome window. Writes to public/img:
// step-2.webp (the chosen flowers in their paper), step-3.webp and step-3-ar.webp (ribbon, greenery and a card, in each language).
// Usage: node tools/render_steps.mjs [seed]      The lettering of the card comes from the built site: run "npm run build" once before.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';                                             // comes with tsx
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); const seed = Number(process.argv[2]) || 17;
const browser = [process.env.SOFTBOX_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && fs.existsSync(p));
if (!browser) throw new Error('Set SOFTBOX_BROWSER to a Chrome or Edge program');
const home = path.join(ROOT, 'out', 'en', 'index.html'); if (!fs.existsSync(home)) throw new Error('Run "npm run build" first: the card is written in the fonts of the built site');
const html = fs.readFileSync(home, 'utf8'); const fonts = html.match(/<html[^>]*class="([^"]*)"/)[1]; const styles = [...html.matchAll(/<link[^>]*href="([^"]+\.css[^"]*)"/g)].map((m) => `<link rel=stylesheet href="${m[1]}">`).join('');

const job = `
import { designFrom, emptyDesign } from './lib/store'; import { ctx2d, makeCanvas } from './lib/engine/images'; import { boundsOf, drawBackground, drawBouquet, loadDesign, placeCard } from './lib/engine/render'; import { cardFonts, readyCardFonts } from './lib/fonts-canvas';
const e = emptyDesign(); const flowers = [['peony', 'blush', 3], ['rose', 'red', 4], ['anemone', 'white', 3], ['ranunculus', 'peach', 4], ['peony', 'burgundy', 2], ['hydrangea', 'blue', 1], ['tulip', 'white', 3], ['daisy', 'white', 3]];
const design = (more) => designFrom(flowers, { shape: 'garden', seed: ${seed}, wrap: { style: 'layered', color: 'ivory' }, ...more });
const finished = (text) => ({ ...design({ ribbon: { ...e.ribbon, on: true, style: 'classic', color: 'burgundy', material: 'satin', size: 1 }, decor: { ...e.decor, leaves: 1, greenery: 2, gypsophila: 2 }, background: 'beige' }), card: { ...e.card, on: true, text, font: 'script', style: 'bordered' } });
async function draw(name, d) {
  const missing = await loadDesign(d, 'full'); if (missing.length) throw new Error('Missing picture: ' + missing.join()); await readyCardFonts(d.card.text);
  const c = makeCanvas(1800, 2250); const x = ctx2d(c); x.scale(1.8, 1.8); x.imageSmoothingQuality = 'high'; drawBackground(x, d.background, 1000, 1250);
  const b = boundsOf(d); const z = Math.min(1.16, 880 / (b.r - b.l), 1100 / (b.b - b.t));          // the bouquet fills its frame, in the middle
  x.translate(500, 635); x.scale(z, z); x.translate(-(b.l + b.r) / 2, -(b.t + b.b) / 2); drawBouquet(x, d, 'full'); placeCard(x, d, cardFonts());
  const o = makeCanvas(900, 1125); const g = ctx2d(o); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, 900, 1125);
  await fetch('/save/' + name, { method: 'POST', body: await new Promise((r) => o.toBlob(r, 'image/webp', 0.86)) });
}
(async () => {
  await draw('step-2.webp', design({ ribbon: { ...e.ribbon, on: false }, decor: { ...e.decor, leaves: 1 }, background: 'burgundy' }));
  await draw('step-3.webp', finished('For you, just because.')); await draw('step-3-ar.webp', finished('إليك، بلا مناسبة'));
})().then(() => fetch('/done', { method: 'POST' }), (q) => fetch('/done', { method: 'POST', body: String(q?.stack ?? q) }));`;
const js = (await build({ stdin: { contents: job, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'esm', tsconfig: path.join(ROOT, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' }, logLevel: 'error' })).outputFiles[0].text;

const TYPES = { '.webp': 'image/webp', '.css': 'text/css', '.woff2': 'font/woff2' }; let end; const done = new Promise((r) => { end = r; });
const server = http.createServer((q, s) => {
  const url = decodeURIComponent(q.url.split('?')[0]);
  if (q.method === 'POST') {
    const parts = []; q.on('data', (c) => parts.push(c)); q.on('end', () => {
      const body = Buffer.concat(parts); s.end();
      if (url === '/done') end(body.toString()); else { fs.writeFileSync(path.join(ROOT, 'public', 'img', path.basename(url)), body); console.log(path.basename(url), body.length >> 10, 'KB'); }
    }); return;
  }
  if (url === '/') { s.setHeader('content-type', 'text/html'); return s.end(`<!doctype html><html class="${fonts}"><meta charset=utf-8>${styles}<script type=module src=/job.js></script>`); }
  if (url === '/job.js') { s.setHeader('content-type', 'text/javascript'); return s.end(js); }
  const base = path.join(ROOT, url.startsWith('/_next/') ? 'out' : 'public'); const f = path.join(base, url);
  if (!f.startsWith(base) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.statusCode = 404; return s.end(); }
  s.setHeader('content-type', TYPES[path.extname(f)] ?? 'application/octet-stream'); fs.createReadStream(f).pipe(s);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'steps-'));
const kid = spawn(browser, ['--headless=new', '--no-first-run', '--disable-extensions', '--disable-sync', `--user-data-dir=${profile}`, '--remote-debugging-port=0', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
const limit = setTimeout(() => end('Timed out after a minute'), 60_000); const problem = await done; clearTimeout(limit); if (problem) { console.error(problem); process.exitCode = 1; }
const close = () => { server.close(); server.closeAllConnections?.(); setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} process.exit(); }, 250); };
if (process.platform === 'win32') spawn('taskkill', ['/PID', String(kid.pid), '/T', '/F'], { stdio: 'ignore' }).on('exit', close); else { kid.kill(); close(); }
