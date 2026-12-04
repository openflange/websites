#!/usr/bin/env node
// Asserts what the hosting must honour, against the PRODUCTION domains (read-only GET/HEAD requests).
//   node scripts/check-live.mjs            all three sites
//   node scripts/check-live.mjs org        one site
//   EXPECT_OVDB=1 node scripts/check-live.mjs com    after the OpenVaultDB discovery document has been published
//   CHECK_BASE_ORG=http://localhost:4871 CHECK_BASE_DEV=… CHECK_BASE_COM=… node scripts/check-live.mjs
//                                           the same checks against local previews (scripts/serve.mjs applies the
//                                           build's _headers and _redirects); page content is still expected to name
//                                           the production domains, and the www-host check is skipped.
// Exits non-zero if any check fails. Hosting: Cloudflare Workers static assets (see DEPLOY.md).
const only = process.argv[2];
const results = [];
const UA = { 'user-agent': 'openflange-check-live/1' };

async function get(url, { redirect = 'manual' } = {}) {
  const res = await fetch(url, { redirect, headers: UA });
  return { status: res.status, headers: res.headers, text: await res.text() };
}
async function check(site, name, fn) {
  if (only && only !== site) return;
  try { const detail = await fn(); results.push({ site, name, ok: true, detail }); }
  catch (e) { results.push({ site, name, ok: false, detail: e.message }); }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const header = (r, h) => r.headers.get(h) ?? '';

// CANON: the production origin that page content (canonical, hreflang, sitemap, $id) names. Requests go to the
// CHECK_BASE_<SITE> origin when one is set (a local preview), else to production.
const CANON = { org: 'https://openflange.org', dev: 'https://openflange.dev', com: 'https://openflange.com' };
const SITES = Object.fromEntries(Object.entries(CANON).map(([s, c]) => [s, (process.env[`CHECK_BASE_${s.toUpperCase()}`] || c).replace(/\/$/, '')]));
const ORG = SITES.org, COM = SITES.com;
const local = (site) => SITES[site] !== CANON[site];
/** A production URL from page content, mapped to where the requests go. */
const here = (site, url) => url.replace(CANON[site], SITES[site]);
/** A Location header without the origin (production or preview). */
const loc = (site, r) => header(r, 'location').replace(CANON[site], '').replace(SITES[site], '');

for (const [site, base] of Object.entries(SITES)) {
  const canon = CANON[site];
  await check(site, 'home page 200, HTML, canonical on its own domain, hreflang', async () => {
    const r = await get(`${base}/`);
    expect(r.status === 200, `status ${r.status}`);
    expect(header(r, 'content-type').includes('text/html'), `content-type ${header(r, 'content-type')}`);
    expect(r.text.includes(`<link rel="canonical" href="${canon}/"`), 'canonical');
    expect(r.text.includes(`hreflang="ru" href="${canon}/ru/"`) && r.text.includes(`hreflang="x-default" href="${canon}/"`), 'hreflang alternates');
  });
  await check(site, 'security headers: HSTS (no preload), CSP with script hashes and frame-ancestors none, X-Frame-Options, Permissions-Policy, nosniff', async () => {
    for (const p of ['/', '/ru/', '/no-such-page-check-live/']) {
      const r = await get(base + p);
      const csp = header(r, 'content-security-policy');
      expect(header(r, 'strict-transport-security') === 'max-age=31536000; includeSubDomains', `${p} HSTS: ${header(r, 'strict-transport-security')}`);
      expect(/script-src 'self' 'wasm-unsafe-eval'( 'sha256-[A-Za-z0-9+/=]+')+;/.test(csp) && /frame-ancestors 'none'/.test(csp) && /object-src 'none'/.test(csp), `${p} CSP: ${csp}`);
      expect(!csp.includes('inline-script-hashes'), `${p} CSP still has the build placeholder`);
      for (const m of r.text.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
        if (/\ssrc=|application\/(ld\+)?json/.test(m[1] ?? '')) continue;
        const { createHash } = await import('node:crypto');
        const h = `'sha256-${createHash('sha256').update(m[2], 'utf8').digest('base64')}'`;
        expect(csp.includes(h), `${p}: an inline script is not allowed by the CSP (${h})`);
      }
      expect(header(r, 'x-frame-options') === 'DENY', `${p} X-Frame-Options: ${header(r, 'x-frame-options')}`);
      expect(/camera=\(\)/.test(header(r, 'permissions-policy')), `${p} Permissions-Policy: ${header(r, 'permissions-policy')}`);
      expect(header(r, 'x-content-type-options') === 'nosniff', `${p} nosniff`);
    }
  });
  await check(site, '/.well-known/security.txt: text/plain, Contact, Policy, Expires in the future, Canonical', async () => {
    const r = await get(`${base}/.well-known/security.txt`);
    expect(r.status === 200 && /^text\/plain/.test(header(r, 'content-type')), `status ${r.status} ${header(r, 'content-type')}`);
    expect(/^Contact: https:\/\/github\.com\/openflange\/websites\/security\/advisories\/new$/m.test(r.text), 'Contact');
    expect(/^Policy: https:\/\/github\.com\/openflange\/\.github\/blob\/main\/SECURITY\.md$/m.test(r.text), 'Policy');
    const exp = /^Expires: (.+)$/m.exec(r.text)?.[1];
    expect(exp && new Date(exp) > new Date(), `Expires: ${exp}`);
    expect(r.text.includes(`Canonical: ${canon}/.well-known/security.txt`), 'Canonical');
  });
  await check(site, '/sitemap.xml redirects (301) to /sitemap-index.xml', async () => {
    const r = await get(`${base}/sitemap.xml`);
    expect(r.status === 301 && loc(site, r) === '/sitemap-index.xml', `${r.status} ${header(r, 'location')}`);
  });
  await check(site, 'Russian home 200 with lang="ru"', async () => {
    const r = await get(`${base}/ru/`);
    expect(r.status === 200 && /<html lang="ru"/.test(r.text), `status ${r.status}`);
  });
  await check(site, 'hashed assets are immutable for a year', async () => {
    const home = await get(`${base}/`);
    const asset = /\/_astro\/[^"]+\.css/.exec(home.text)?.[0];
    expect(asset, 'no /_astro/ stylesheet found in the home page');
    const r = await get(base + asset);
    expect(r.status === 200, `status ${r.status}`);
    expect(/max-age=31536000/.test(header(r, 'cache-control')) && /immutable/.test(header(r, 'cache-control')), `cache-control: ${header(r, 'cache-control')}`);
    return asset;
  });
  await check(site, 'HTML is revalidated (no long cache)', async () => {
    const cc = header(await get(`${base}/`), 'cache-control');
    const age = Number(/max-age=(\d+)/.exec(cc)?.[1] ?? 0);
    expect(age <= 600, `cache-control: ${cc}`);
  });
  await check(site, 'unknown URL is a real 404 with the site 404 page; /ru/ gets the Russian one', async () => {
    const a = await get(`${base}/no-such-page-check-live/`);
    expect(a.status === 404, `status ${a.status}`);
    expect(/<html lang="en"/.test(a.text) && /<h1/.test(a.text), 'English 404 page body');
    const b = await get(`${base}/ru/no-such-page-check-live/`);
    expect(b.status === 404 && /<html lang="ru"/.test(b.text), `ru status ${b.status}`);
  });
  await check(site, 'llms.txt: text/plain utf-8, CORS, both languages', async () => {
    for (const p of ['/llms.txt', '/ru/llms.txt']) {
      const r = await get(base + p);
      expect(r.status === 200, `${p} status ${r.status}`);
      expect(/text\/plain/.test(header(r, 'content-type')), `${p} content-type ${header(r, 'content-type')}`);
      expect(/charset=utf-8/i.test(header(r, 'content-type')), `${p} has no utf-8 charset: ${header(r, 'content-type')}`);
      expect(header(r, 'access-control-allow-origin') === '*', `${p} CORS`);
    }
  });
  await check(site, 'robots.txt and sitemap', async () => {
    const r = await get(`${base}/robots.txt`);
    expect(r.status === 200 && r.text.includes(`Sitemap: ${canon}/sitemap-index.xml`), 'robots.txt');
    const s = await get(`${base}/sitemap-0.xml`);
    expect(s.status === 200 && s.text.includes(`<loc>${canon}/</loc>`) && s.text.includes('hreflang="ru"'), 'sitemap-0.xml');
  });
  if (!local(site)) await check(site, 'www host redirects (301) to the apex, keeping path and query', async () => {
    const host = new URL(base).host;
    const r = await fetch(`https://www.${host}/ru/check-live/?q=1`, { redirect: 'manual', headers: UA, signal: AbortSignal.timeout(10000) });
    expect(r.status === 301, `status ${r.status}`);
    expect(r.headers.get('location') === `${base}/ru/check-live/?q=1`, `location: ${r.headers.get('location')}`);
  });
  await check(site, 'every page in the sitemap is served as text/html with status 200', async () => {
    // Regression: a `/schemas/*` header rule once re-typed the HTML page /schemas/ as application/schema+json.
    const xml = (await get(`${base}/sitemap-0.xml`)).text;
    const urls = [...new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => here(site, m[1])))];
    expect(urls.length > 5, `only ${urls.length} URLs in the sitemap`);
    const bad = [];
    let next = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (next < urls.length) {
        const url = urls[next++];
        // A dropped connection is retried (twice); a wrong status or type is a failure straight away.
        for (let attempt = 1; ; attempt++) {
          try {
            const r = await fetch(url, { method: 'HEAD', redirect: 'manual', headers: UA, signal: AbortSignal.timeout(20000) });
            const type = r.headers.get('content-type') ?? '';
            if (r.status !== 200 || !/^text\/html\b/i.test(type)) bad.push(`${url.replace(base, '')} -> ${r.status} ${type}`);
            break;
          } catch (e) {
            if (attempt === 3) { bad.push(`${url.replace(base, '')} -> ${e.message} (3 attempts)`); break; }
            await new Promise((f) => setTimeout(f, 500 * attempt));
          }
        }
      }
    }));
    expect(bad.length === 0, `${bad.length} of ${urls.length}: ${bad.slice(0, 6).join('; ')}`);
    return `${urls.length} pages`;
  });
  await check(site, 'no cross-site redirect', async () => {
    const r = await get(`${base}/`);
    expect(!header(r, 'location'), `location: ${header(r, 'location')}`);
  });
}

// ---- openflange.org: identifiers, machine files, redirects
const IDS = ['pipe', 'pipeline', 'cli', 'http', 'registry', 'std', 'test', 'lock', 'package', 'layout'];
await check('org', 'every spec identifier resolves; no-slash form reaches the page in one redirect; canonical and sitemap use the slash form', async () => {
  const sitemap = (await get(`${ORG}/sitemap-0.xml`)).text;
  const C = CANON.org;
  for (const id of IDS) {
    const page = await get(`${ORG}/${id}/v0.1/`);
    expect(page.status === 200, `/${id}/v0.1/ status ${page.status}`);
    expect(page.text.includes(`<link rel="canonical" href="${C}/${id}/v0.1/"`), `/${id}/v0.1/ canonical`);
    expect(page.text.includes(`"identifier":"openflange.org/${id}/v0.1"`), `/${id}/v0.1/ JSON-LD identifier`);
    expect(sitemap.includes(`<loc>${C}/${id}/v0.1/</loc>`), `sitemap lists /${id}/v0.1/`);
    const bare = await get(`${ORG}/${id}/v0.1`);
    if (bare.status !== 200) {
      expect([301, 302, 307, 308].includes(bare.status) && loc('org', bare) === `/${id}/v0.1/`, `/${id}/v0.1 -> ${bare.status} ${header(bare, 'location')}`);
    }
    const followed = await get(`${ORG}/${id}/v0.1`, { redirect: 'follow' });
    expect(followed.status === 200, `/${id}/v0.1 followed: ${followed.status}`);
    const ru = await get(`${ORG}/ru/${id}/v0.1/`);
    expect(ru.status === 200 && ru.text.includes(`<link rel="canonical" href="${C}/ru/${id}/v0.1/"`), `/ru/${id}/v0.1/`);
  }
});
await check('org', 'schema index pages are HTML (the schema header rule applies to the .json files only)', async () => {
  for (const p of ['/schemas/', '/ru/schemas/']) {
    const r = await get(ORG + p);
    expect(r.status === 200, `${p} status ${r.status}`);
    expect(/^text\/html\b/i.test(header(r, 'content-type')), `${p} content-type ${header(r, 'content-type')}`);
    expect(/<html lang="(en|ru)"/.test(r.text) && r.text.includes('.schema.json'), `${p} body`);
  }
});
await check('org', 'raw Markdown: text/markdown utf-8 with CORS', async () => {
  const r = await get(`${ORG}/pipe/v0.1.md`);
  expect(r.status === 200, `status ${r.status}`);
  expect(/^text\/markdown;\s*charset=utf-8/i.test(header(r, 'content-type')), `content-type ${header(r, 'content-type')}`);
  expect(header(r, 'access-control-allow-origin') === '*', 'CORS');
  expect(r.text.startsWith('---\n'), 'body is the Markdown source');
});
await check('org', 'schemas: application/schema+json with CORS; $id resolves to itself', async () => {
  const r = await get(`${ORG}/schemas/pipe-v0.1.schema.json`);
  expect(r.status === 200, `status ${r.status}`);
  expect(/application\/schema\+json/.test(header(r, 'content-type')), `content-type ${header(r, 'content-type')}`);
  expect(header(r, 'access-control-allow-origin') === '*', 'CORS');
  expect(JSON.parse(r.text).$id === `${CANON.org}/schemas/pipe-v0.1.schema.json`, '$id');
});
await check('org', 'llms-full.txt served; llms.txt Markdown links resolve', async () => {
  const full = await get(`${ORG}/llms-full.txt`);
  expect(full.status === 200 && header(full, 'access-control-allow-origin') === '*', 'llms-full.txt');
  const links = [...(await get(`${ORG}/llms.txt`)).text.matchAll(/\]\((https:\/\/openflange\.org\/[^)]+\.md)\)/g)].map((m) => m[1]);
  expect(links.length >= 8, `only ${links.length} Markdown links`);
  for (const l of links) expect((await get(here('org', l))).status === 200, `${l} not 200`);
  return `${links.length} Markdown links`;
});
await check('org', 'old /specs/<name>/v0.1/ paths redirect (301) to the identifier path; /<name>/latest goes to the newest version', async () => {
  for (const [from, to, codes] of [['/specs/pipe/v0.1/', '/pipe/v0.1/', [301, 308]], ['/specs/registry/v0.1', '/registry/v0.1/', [301, 308]], ['/ru/specs/pipe/v0.1/', '/ru/pipe/v0.1/', [301, 308]], ['/pipe/latest/', '/pipe/v0.1/', [302, 307]], ['/pipe/latest', '/pipe/v0.1/', [302, 307]]]) {
    const r = await get(ORG + from);
    expect(codes.includes(r.status) && loc('org', r) === to, `${from} -> ${r.status} ${header(r, 'location')}`);
  }
  const index = await get(`${ORG}/specs/`);
  expect(index.status === 200, '/specs/ index still served');
});
await check('org', 'RFC index lists RFC 0001-0003', async () => {
  const r = await get(`${ORG}/rfcs/`);
  for (const n of ['0001', '0002', '0003']) expect(new RegExp(`/rfcs/${n}-`).test(r.text), `RFC ${n} missing`);
});

// ---- openflange.com: the registry as data
await check('com', 'index.json and index.ndjson: JSON, CORS, short cache', async () => {
  const j = await get(`${COM}/index.json`);
  expect(j.status === 200 && /application\/json/.test(header(j, 'content-type')), `index.json ${j.status} ${header(j, 'content-type')}`);
  expect(header(j, 'access-control-allow-origin') === '*', 'index.json CORS');
  const index = JSON.parse(j.text);
  expect(Array.isArray(index.pipes) && index.pipes.length > 0, 'pipes');
  const n = await get(`${COM}/index.ndjson`);
  expect(n.status === 200 && header(n, 'access-control-allow-origin') === '*', 'index.ndjson');
  expect(/ndjson|json/.test(header(n, 'content-type')), `index.ndjson content-type "${header(n, 'content-type')}"`);
  expect(n.text.trim().split('\n').length === index.pipes.length, 'ndjson line count equals pipes');
  for (const r of [j, n]) expect(Number(/max-age=(\d+)/.exec(header(r, 'cache-control'))?.[1] ?? 1e9) <= 600, `cache-control ${header(r, 'cache-control')}`);
  const p = index.pipes[0];
  for (const prefix of ['', '/ru']) expect((await get(`${COM}${prefix}/pipes/${p.publisher}/${p.name}/`)).status === 200, `${prefix} pipe page for ${p.id}`);
  return `${index.pipes.length} pipes`;
});
await check('com', 'Pagefind index is static and readable cross-origin', async () => {
  const r = await get(`${COM}/pagefind/pagefind.js`);
  expect(r.status === 200 && header(r, 'access-control-allow-origin') === '*', `status ${r.status}`);
});
await check('com', process.env.EXPECT_OVDB === '1' ? '/.well-known/openvaultdb is published as JSON with CORS' : '/.well-known/openvaultdb is NOT published (flag off)', async () => {
  const r = await get(`${COM}/.well-known/openvaultdb`);
  if (process.env.EXPECT_OVDB === '1') {
    expect(r.status === 200 && /application\/json/.test(header(r, 'content-type')) && header(r, 'access-control-allow-origin') === '*', `status ${r.status} ${header(r, 'content-type')}`);
    expect(JSON.parse(r.text).protocol === 'openvaultdb/0.1', 'body');
  } else expect(r.status === 404, `status ${r.status}`);
});

let failed = 0;
for (const r of results) {
  if (!r.ok) failed++;
  console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.site}  ${r.name}${r.detail ? `  [${r.detail}]` : ''}`);
}
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
