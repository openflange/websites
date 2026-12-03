# Deploying the OpenFlange sites

Three independent static sites, one Cloudflare Pages project each. Nothing here has been deployed: the projects,
domains and secrets below still have to be created by a person with access to the Cloudflare account.

| Site | Domain | Pages project | Directory | Build output |
|---|---|---|---|---|
| Standard | openflange.org | `openflange-org` | `sites/org` | `sites/org/dist` |
| Developers | openflange.dev | `openflange-dev` | `sites/dev` | `sites/dev/dist` |
| Registry | openflange.com | `openflange-com` | `sites/com` | `sites/com/dist` |

Each site has its own `wrangler.toml` (`name`, `pages_build_output_dir = "./dist"`), `_headers`, `robots.txt`,
sitemap and Pagefind index. No site redirects to another: `.com` and `.dev` are sites in their own right.
Each site is published in English (root) and Russian (`/ru/`).

## Inputs

| Variable | Used by | Default | Meaning |
|---|---|---|---|
| `SPEC_DIR` | org | `../../../spec` (relative to `sites/org`) | Checkout of the spec repository: `specs/<name>/v0.1.md`, `schemas/*.json`, `rfcs/*.md`, root Markdown. Missing files produce honest "not yet published" pages, never a failed build. |
| `REGISTRY_INDEX` | com | `../../../registry/dist/index.json` (relative to `sites/com`) | Generated registry index (`node tools/build-index.mjs` in the registry repository). `index.ndjson` next to it is copied too. |
| `ALLOW_SAMPLE_INDEX` | com | unset | `1` = if the index is missing, build from the synthetic `sites/com/fixtures/index.sample.json` (banner + `noindex`). For previews and tests only; never set it for production. |
| `PUBLISH_OVDB_DISCOVERY` | com | unset | `1` = publish `sites/com/ovdb/well-known-openvaultdb.json` at `/.well-known/openvaultdb`. Leave unset until the OpenVaultDB deployment it points at exists. |
| `OUT_DIR` | all | `dist` | Output directory (tests use it for isolated builds). |

Availability labels (Available / In development / Planned) on all three sites come from one file:
`sites/dev/src/data/availability.json`. Flip a status there and rebuild; do not edit pages.

## Manual deploy

Requirements: Node 22, pnpm 12, a Cloudflare API token with "Cloudflare Pages: Edit", and the account id.

```sh
pnpm install --frozen-lockfile

# content: sibling checkouts, or point the variables elsewhere
(cd ../registry && node tools/build-index.mjs)

pnpm build          # all three; or pnpm build:org | build:dev | build:com
pnpm test           # must pass before deploying

# one-time, per project
npx wrangler@4 pages project create openflange-org --production-branch main
npx wrangler@4 pages project create openflange-dev --production-branch main
npx wrangler@4 pages project create openflange-com --production-branch main

# deploy (run from the site directory so wrangler.toml is picked up)
(cd sites/org && npx wrangler@4 pages deploy ./dist --project-name openflange-org --branch main)
(cd sites/dev && npx wrangler@4 pages deploy ./dist --project-name openflange-dev --branch main)
(cd sites/com && npx wrangler@4 pages deploy ./dist --project-name openflange-com --branch main)
```

Then, in the Cloudflare dashboard, attach the custom domain to each project (Pages → project → Custom domains):
`openflange.org`, `openflange.dev`, `openflange.com`. Add `www.` only as a redirect to the apex if wanted.

Preview without deploying: `pnpm --filter @openflange/site-org preview` (also `site-dev`, `site-com`) serves the
built `dist` with the dependency-free server in `scripts/serve.mjs`.

## CI deploy

`.github/workflows/deploy.yml` is `workflow_dispatch` only: choose a site, the job builds and tests it, then deploys
with Wrangler. It runs in the GitHub environment `production-org`, `production-dev` or `production-com`.

Set up once:

1. Create the three environments (Settings → Environments) and add required reviewers to each, so every deploy
   needs an approval.
2. Add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to each environment (not to the repository).
3. Create the three Pages projects (commands above) and attach the domains.

`.github/workflows/ci.yml` builds all three sites and runs the build tests and browser tests on every push and
pull request. It never deploys.

## What the hosting must honour

- `_headers` (generated into each `dist`): `/_astro/*` is immutable for one year (file names are content-hashed);
  HTML keeps the Pages default (revalidated on each request); `index.json`, `index.ndjson`, `/pagefind/*`,
  `/schemas/*`, `/llms*.txt` and raw Markdown are cached for five minutes.
- CORS `Access-Control-Allow-Origin: *` on: org `/schemas/*`, `/<name>/<version>.md`, `/llms.txt`, `/llms-full.txt`;
  dev `/llms.txt`; com `/index.json`, `/index.ndjson`, `/pagefind/*`, `/llms.txt`.
- Content types set in `_headers`: `/schemas/*` → `application/schema+json`; `/<name>/<version>.md` →
  `text/markdown; charset=utf-8`.
- `_redirects` (org only, same-domain): `/specs/<name>/<version>/` → `/<name>/<version>/` (301) and
  `/<name>/latest` → newest version (302), plus the `/ru/` equivalents.
- Spec identifiers are URLs: `https://openflange.org/pipe/v0.1` must return the page (Pages adds the trailing
  slash with a single redirect). Do not add redirect rules that send `/x/` back to `/x`.
- `404.html` at the root and `/ru/404.html` (Pages serves the nearest one).

## After deploying — checks

```sh
curl -sI https://openflange.org/registry/v0.1/ | head -1
curl -sI https://openflange.org/pipe/v0.1.md | grep -i -E 'content-type|access-control'
curl -sI https://openflange.org/schemas/pipe-v0.1.schema.json | grep -i -E 'content-type|access-control'
curl -sI https://openflange.com/index.json | grep -i access-control
curl -s  https://openflange.org/llms.txt | head -5
curl -sI https://openflange.org/ru/ | head -1
```

## Rollback

Cloudflare Pages keeps every deployment: Pages → project → Deployments → choose the previous one → "Rollback".
