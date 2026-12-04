# Deploying the OpenFlange sites

Three independent static sites, each served as a **Cloudflare Workers static-assets** deployment (assets only, no
Worker script). They are live at https://openflange.org, https://openflange.dev and https://openflange.com.

| Site | Domain | Worker name | Directory | Assets directory |
|---|---|---|---|---|
| Standard | openflange.org | `openflange-org` | `sites/org` | `sites/org/dist` |
| Developers | openflange.dev | `openflange-dev` | `sites/dev` | `sites/dev/dist` |
| Registry | openflange.com | `openflange-com` | `sites/com` | `sites/com/dist` |

Each site has its own `wrangler.jsonc`:

- `assets.directory: "./dist"`;
- `assets.not_found_handling: "404-page"` — an unknown URL returns status 404 with the nearest `404.html`
  (`/404.html`, or `/ru/404.html` for `/ru/…`);
- `assets.html_handling: "auto-trailing-slash"` — `/registry/v0.1/` serves `registry/v0.1/index.html`;
  `/registry/v0.1` answers with one redirect (307) to the slash form. Canonical tags and sitemaps use the slash form;
- `routes: [{ "pattern": "openflange.<tld>", "custom_domain": true }]` — the apex domain only.

`_headers` and `_redirects` in each `dist` are honoured by static assets. No site redirects to another: `.com` and
`.dev` are sites in their own right. Each site is published in English (root) and Russian (`/ru/`).

**`www.` hosts redirect to the apex; they are not a second copy of the site.** This is configured at the Cloudflare
zone level for each of the three domains, not in this repository: a proxied placeholder `AAAA` record for `www` plus
a zone Redirect Rule (`https://www.openflange.<tld>/*` → `https://openflange.<tld>/*`, 301, path and query
preserved). Do not add `www` routes to `wrangler.jsonc`. All links, canonical URLs and sitemaps use the apex.
`scripts/check-live.mjs` checks the redirect.

## Inputs

| Variable | Used by | Default | Meaning |
|---|---|---|---|
| `SPEC_DIR` | org | `../../../spec` (relative to `sites/org`) | Checkout of the spec repository: `specs/<name>/v0.1.md`, `schemas/*.json`, `rfcs/*.md`, root Markdown. Missing files produce honest "not yet published" pages, never a failed build. |
| `REGISTRY_INDEX` | com | `../../../registry/dist/index.json` (relative to `sites/com`) | Generated registry index (`node tools/build-index.mjs` in the registry repository). `index.ndjson` next to it is copied too. |
| `ALLOW_SAMPLE_INDEX` | com | unset | `1` = if the index is missing, build from the synthetic `sites/com/fixtures/index.sample.json` (banner + `noindex`). For previews and tests only; never set it for production. |
| `PUBLISH_OVDB_DISCOVERY` | com | unset | `1` = publish `sites/com/ovdb/well-known-openvaultdb.json` at `/.well-known/openvaultdb`. Leave unset until the OpenVaultDB deployment it points at exists. |
| `STD_DIR` | dev | `../../../spec/std/0.1` (relative to `sites/dev`) | Standard-library pipe manifests and tests (`<name>/OPENFLANGE.md`, `<name>/tests/*.test.yaml`) for the `/std/` catalogue. Missing directory = honest empty state. |
| `BENCH_RESULTS` | dev | `../../../openflange-go/benchmarks/batch/results.json` (relative to `sites/dev`) | Batch benchmark results for `/benchmarks/batch/`. Missing file = "results not published yet", page kept out of nav and sitemap. |
| `OUT_DIR` | all | `dist` | Output directory (tests use it for isolated builds). |

Availability labels (Available / In development / Planned) on all three sites come from one file:
`sites/dev/src/data/availability.json`. Flip a status there and rebuild; do not edit pages.

## Manual deploy

Requirements: Node 22, pnpm 12, and Cloudflare credentials in the environment: `CLOUDFLARE_API_TOKEN` (a token
allowed to edit Workers scripts and routes for the account and zones) and `CLOUDFLARE_ACCOUNT_ID`. Keep them in a
file outside the repository and source it; never commit them.

```sh
pnpm install --frozen-lockfile

# content: sibling checkouts, or point SPEC_DIR / REGISTRY_INDEX elsewhere
(cd ../registry && node tools/build-index.mjs)

pnpm build          # all three; or pnpm build:org | build:dev | build:com
pnpm test           # must pass before deploying

# deploy one site (run from the site directory so wrangler.jsonc is picked up)
(cd sites/org && npx wrangler@4 deploy)
(cd sites/dev && npx wrangler@4 deploy)
(cd sites/com && npx wrangler@4 deploy)

node scripts/check-live.mjs      # asserts the hosting behaviour below against the production domains
```

The first `wrangler deploy` of a site creates the Worker and attaches the custom domain named in `routes` (the zone
must be in the same Cloudflare account). There is nothing else to create.

Preview without deploying: `pnpm --filter @openflange/site-org preview` (also `site-dev`, `site-com`) serves the
built `dist` with the dependency-free server in `scripts/serve.mjs`. It mimics the 404 and trailing-slash behaviour
and applies the build's `_headers` (Content-Security-Policy included) and its literal `_redirects` rules. The same
checks as against production, but against local previews:
`CHECK_BASE_ORG=http://localhost:<port> CHECK_BASE_DEV=… CHECK_BASE_COM=… node scripts/check-live.mjs`.

## CI deploy

`.github/workflows/deploy.yml` is `workflow_dispatch` only: choose a site, the job builds and tests it, runs
`wrangler deploy` in the site directory and then `node scripts/check-live.mjs <site>`. It runs in the GitHub
environment `production-org`, `production-dev` or `production-com`.

Set up once:

1. Create the three environments (Settings → Environments) and add required reviewers to each, so every deploy
   needs an approval.
2. Add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to each environment (not to the repository).

`.github/workflows/ci.yml` builds all three sites and runs the build tests and browser tests on every push and
pull request. It never deploys.

## What the hosting must honour

Checked by `node scripts/check-live.mjs` (read-only requests to the production domains; exits non-zero on failure).

- `_headers` (generated into each `dist`): `/_astro/*` is immutable for one year (file names are content-hashed);
  HTML keeps the platform default (`max-age=0, must-revalidate`); `index.json`, `index.ndjson`, `/pagefind/*`,
  `/schemas/*`, `/llms*.txt` and raw Markdown are cached for five minutes.
- CORS `Access-Control-Allow-Origin: *` on: org `/schemas/*.json`, `/<name>/<version>.md`, `/llms.txt`, `/ru/llms.txt`,
  `/llms-full.txt`; dev `/llms.txt`, `/ru/llms.txt`; com `/index.json`, `/index.ndjson`, `/pagefind/*`, `/llms.txt`,
  `/ru/llms.txt`.
- Content types set in `_headers`: `/schemas/*.json` → `application/schema+json`; `/<name>/<version>.md` →
  `text/markdown; charset=utf-8`; `/llms*.txt` → `text/plain; charset=utf-8`; `/index.ndjson` →
  `application/x-ndjson` (the platform sends no type for that extension otherwise).
- A rule that sets `Content-Type` must name a file extension or an exact file. `/schemas/*` once re-typed the HTML
  index page `/schemas/` as `application/schema+json` and browsers showed its source; `scripts/hosting.test.mjs`
  (part of `pnpm test`) fails on any rule that re-types an HTML page, and `check-live.mjs` requests every sitemap
  URL and requires `text/html`.
- Security headers on every response (`/*` in `_headers`): `Strict-Transport-Security: max-age=31536000;
  includeSubDomains` (no `preload`), a Content-Security-Policy (`default-src 'self'`, `frame-ancestors 'none'`,
  `'wasm-unsafe-eval'` for Pagefind), `X-Frame-Options: DENY`, a deny-all `Permissions-Policy` and `nosniff`.
  Inline scripts are allowed by hash only: `public/_headers` carries the placeholder `'inline-script-hashes'` and the
  build (`scripts/build-site.mjs` → `finishHosting` in `scripts/hosting.mjs`) replaces it with the sha256 of every
  inline script in the built pages, so deploy the `dist/_headers` of the same build. `check-live.mjs` recomputes the
  hashes of the served pages and fails on any inline script the policy does not allow.
- `/.well-known/security.txt` (RFC 9116) on each site: Contact (GitHub private vulnerability reporting), Policy
  (`openflange/.github` SECURITY.md), Expires, Canonical. Expires is 2027-06-04, under a year as RFC 9116 recommends: before that date, move it six
  months to a year ahead in `sites/*/public/.well-known/security.txt` and redeploy all three sites.
- `_redirects` (same-domain): every site `/sitemap.xml` → `/sitemap-index.xml` (301, added by the build); org also
  `/specs/<name>/<version>/` → `/<name>/<version>/` (301) and `/<name>/latest` → newest version (302), plus the
  `/ru/` equivalents.
- Spec identifiers are URLs: `https://openflange.org/pipe/v0.1` reaches the page with a single redirect to the
  slash form; `https://openflange.org/pipe/v0.1/` is the canonical URL.
- Unknown URLs return status 404 with the site's 404 page (`/ru/…` gets the Russian one).
- `https://openflange.com/.well-known/openvaultdb` is 404 until a build is made with `PUBLISH_OVDB_DISCOVERY=1`
  (then check with `EXPECT_OVDB=1 node scripts/check-live.mjs com`).

## Rollback

`npx wrangler@4 rollback` in the site directory returns to the previous deployment (or pick a version in the
Cloudflare dashboard: Workers & Pages → the Worker → Deployments). Then run `node scripts/check-live.mjs`.
