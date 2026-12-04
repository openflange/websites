#!/usr/bin/env node
// Generates the committed brand assets for each site: public/favicon.svg, public/apple-touch-icon.png (180px)
// and public/og.png (1200x630). public/favicon.ico (16, 32 and 48 px PNG entries, for clients that ask for /favicon.ico)
// is rendered from favicon.svg separately; redo it when the mark changes. Re-run after changing the mark, the accents or the headlines:
//   node scripts/make-brand-assets.mjs        (needs Playwright Chromium; see scripts/browser-env.sh)
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'packages/ui/package.json'));
const font = (pkg, file) => fs.readFileSync(path.join(path.dirname(require.resolve(`${pkg}/package.json`)), 'files', file)).toString('base64');
const display = font('@fontsource-variable/geologica', 'geologica-latin-wght-normal.woff2');
const mono = font('@fontsource-variable/jetbrains-mono', 'jetbrains-mono-latin-wght-normal.woff2');
const text = font('@fontsource-variable/inter', 'inter-latin-wght-normal.woff2');

const SITES = {
  org: { label: 'STANDARD', host: 'openflange.org', a: '#74b8ff', a2: '#56d6c8', light: '#0b5cad', light2: '#0f7a6c', h: ['Different pipes.', 'One standard.'], sub: 'An open standard for data-processing steps that connect without glue code.' },
  dev: { label: 'DEVELOPERS', host: 'openflange.dev', a: '#b9a0ff', a2: '#ff9bd6', light: '#6336d1', light2: '#b0237f', h: ['Build a pipe.', 'Connect to anything.'], sub: 'Keep your language and runtime. Add one small file. Plug into any pipeline.' },
  com: { label: 'REGISTRY', host: 'openflange.com', a: '#ffa366', a2: '#f7c64f', light: '#ad3f0b', light2: '#8a6a00', h: ['Discover. Connect.', 'Compose.'], sub: 'A directory of pipes that declare what they take, what they give and how they are licensed.' },
};

function mark({ ring, hole, bore }) {
  const bolts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `<circle cx="${(16 + 10 * Math.cos(a)).toFixed(2)}" cy="${(16 + 10 * Math.sin(a)).toFixed(2)}" r="1.9" fill="${hole}"/>`;
  }).join('');
  return `<circle cx="16" cy="16" r="15" fill="${ring}"/><circle cx="16" cy="16" r="6.25" fill="${hole}"/><circle cx="16" cy="16" r="4" fill="${bore}"/>${bolts}`;
}

const browser = await chromium.launch();
for (const [key, s] of Object.entries(SITES)) {
  const pub = path.join(root, 'sites', key, 'public');
  // favicon: adapts to the browser theme; holes are transparent cut-outs via a mask so it works on any tab colour
  const bolts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `<circle cx="${(16 + 10 * Math.cos(a)).toFixed(2)}" cy="${(16 + 10 * Math.sin(a)).toFixed(2)}" r="2.1"/>`;
  }).join('');
  fs.writeFileSync(path.join(pub, 'favicon.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><style>.r{fill:#0d1624}.b{fill:${s.light}}@media(prefers-color-scheme:dark){.r{fill:#e9eef5}.b{fill:${s.a}}}</style>` +
    `<mask id="m"><rect width="32" height="32" fill="#fff"/><circle cx="16" cy="16" r="6.5"/>${bolts}</mask>` +
    `<circle class="r" cx="16" cy="16" r="15.5" mask="url(#m)"/><circle class="b" cx="16" cy="16" r="4.2"/></svg>\n`);

  const page = await browser.newPage({ viewport: { width: 180, height: 180 } });
  await page.setContent(`<body style="margin:0;background:#090e15;display:grid;place-items:center;height:180px"><svg width="132" height="132" viewBox="0 0 32 32">${mark({ ring: '#e9eef5', hole: '#090e15', bore: s.a })}</svg></body>`);
  await page.screenshot({ path: path.join(pub, 'apple-touch-icon.png') });

  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(`<style>
    @font-face{font-family:D;src:url(data:font/woff2;base64,${display});font-weight:100 900}
    @font-face{font-family:M;src:url(data:font/woff2;base64,${mono});font-weight:100 800}
    @font-face{font-family:T;src:url(data:font/woff2;base64,${text});font-weight:100 900}
    body{margin:0;width:1200px;height:630px;background:#fbfcfd;color:#0d1624;font-family:T;position:relative;overflow:hidden}
    .mesh{position:absolute;inset:0;background:radial-gradient(900px 500px at 88% -10%,${s.light}26,transparent 70%),radial-gradient(700px 420px at 0% 110%,${s.light2}1f,transparent 70%)}
    .grid{position:absolute;inset:0;background-image:linear-gradient(#dfe5ec 1px,transparent 1px),linear-gradient(90deg,#dfe5ec 1px,transparent 1px);background-size:48px 48px;opacity:.7;-webkit-mask-image:radial-gradient(ellipse 80% 80% at 60% 30%,#000 10%,transparent 75%)}
    .wrap{position:absolute;inset:64px 72px;display:flex;flex-direction:column;justify-content:space-between}
    .brand{display:flex;align-items:center;gap:18px;font:700 38px D;letter-spacing:-.03em}
    .chip{font:600 17px M;letter-spacing:.08em;color:${s.light};border:1.5px solid ${s.light}66;background:${s.light}14;padding:5px 12px;border-radius:8px}
    h1{font:700 88px/1.02 D;letter-spacing:-.04em;margin:0 0 26px}
    h1 em{font-style:normal;background:linear-gradient(100deg,${s.light},${s.light2});-webkit-background-clip:text;color:transparent}
    p{font:400 29px/1.4 T;color:#465466;margin:0;max-width:860px}
    .foot{font:500 22px M;color:#465466;display:flex;justify-content:space-between}
    .big{position:absolute;right:-90px;bottom:-110px;opacity:.09}
  </style><div class="mesh"></div><div class="grid"></div>
  <svg class="big" width="520" height="520" viewBox="0 0 32 32">${mark({ ring: '#0d1624', hole: '#fbfcfd', bore: s.light })}</svg>
  <div class="wrap">
    <div class="brand"><svg width="56" height="56" viewBox="0 0 32 32">${mark({ ring: '#0d1624', hole: '#fbfcfd', bore: s.light })}</svg>OpenFlange <span class="chip">${s.label}</span></div>
    <div><h1>${s.h[0]}<br><em>${s.h[1]}</em></h1><p>${s.sub}</p></div>
    <div class="foot"><span>${s.host}</span><span>Draft v0.1 · Experimental</span></div>
  </div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(pub, 'og.png') });
  await page.close();
  console.log(`brand assets written: sites/${key}/public/{favicon.svg,apple-touch-icon.png,og.png}`);
}
await browser.close();
