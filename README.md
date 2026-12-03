# OpenFlange websites

Three static sites that share one design system. English at the root, Russian under `/ru/`.

| Site | Domain | Package | What it is |
|---|---|---|---|
| Standard | https://openflange.org | `sites/org` (`@openflange/site-org`) | Specifications, schemas, RFCs, governance. Every `spec:` identifier is a page: `/pipe/v0.1/`. |
| Developers | https://openflange.dev | `sites/dev` (`@openflange/site-dev`) | Quickstart, CLI reference, Go SDK, concepts, examples. |
| Registry | https://openflange.com | `sites/com` (`@openflange/site-com`) | Directory of pipes generated from the registry index, with in-browser search. |

Shared code is in `packages/ui` (`@openflange/ui`): layout, header (site switcher, language switcher, light / dark /
system theme control), footer, tokens, components, diagrams, Markdown renderer, i18n helpers.

Status: draft v0.1, experimental. The sites are live; deployment is described in `DEPLOY.md` (Cloudflare Workers static assets, `wrangler deploy` per site, then `node scripts/check-live.mjs`). "OpenFlange" is a working name (trademark not cleared).

## Requirements

Node 22, pnpm 12. No other services. Astro (static output), Pagefind for search, Playwright for browser tests.

## Commands

```sh
pnpm install
pnpm build                 # build all three sites into sites/<site>/dist (Astro build + Pagefind index)
pnpm build:org             # or build:dev / build:com
pnpm test                  # dictionary checks + per-site build tests (node:test); builds into sites/<site>/.test-dist
pnpm test:e2e              # Playwright: directory search, search dialog, languages, themes, axe-core accessibility
pnpm screenshots           # full-page screenshots into the git-ignored docs/screenshots-full (EN + RU, light + dark, 1440 + 390)
node scripts/check-live.mjs  # assert headers, redirects, 404s and identifiers on the production domains
pnpm lighthouse            # Lighthouse mobile + desktop on the built sites -> docs/lighthouse.md
pnpm dev:org               # Astro dev server for one site (dev:dev, dev:com); search needs a real build
```

Browser tests need Chromium: in CI `pnpm exec playwright install --with-deps chromium`; on a machine without
root, `. scripts/browser-env.sh` unpacks the missing system libraries into `~/.cache` and sets `LD_LIBRARY_PATH`.

## Content inputs

| Variable | Site | Default | |
|---|---|---|---|
| `SPEC_DIR` | org | `../../../spec` | Spec repository checkout. Reads `specs/<name>/v0.1.md` (frontmatter `title, spec, version, status, updated, summary`), `schemas/*.json`, `rfcs/*.md`, and root Markdown (`GOVERNANCE.md`, `CHANGELOG.md`, `BRAND.md`, …). Anything missing renders an honest "not yet published" state. |
| `REGISTRY_INDEX` | com | `../../../registry/dist/index.json` | Registry index. With no index the site renders "No registry data in this build". |
| `ALLOW_SAMPLE_INDEX` | com | unset | `1`: fall back to the synthetic `sites/com/fixtures/index.sample.json` (clearly labelled, `noindex`). |
| `PUBLISH_OVDB_DISCOVERY` | com | unset | `1`: publish the prepared OpenVaultDB discovery document at `/.well-known/openvaultdb`. |
| `STD_DIR` | dev | `../../../spec/std/0.1` | Standard-library manifests and tests for the `/std/` catalogue. |
| `BENCH_RESULTS` | dev | `../../../openflange-go/benchmarks/batch/results.json` | Batch benchmark results for `/benchmarks/batch/`; absent = honest empty state. |
| `OUT_DIR` | all | `dist` | Build output directory. |

Single data files:

- `sites/dev/src/data/availability.json` — Available / In development / Planned for every tool and example on all three sites.
- `sites/org/src/data/identifiers.json` — every spec identifier → page (owner spec, schemas, status).

## Languages

- `packages/ui/src/i18n/{en,ru}.json` — shared UI strings; `sites/<site>/src/i18n/{en,ru}.json` — one dictionary per site.
- Pages live in `src/pages/[...locale]/`; `/x/` is English, `/ru/x/` Russian. Every page has both, with `hreflang`
  alternates in the head and the sitemap. There is no redirect by browser language.
- Normative specifications, schemas, raw Markdown, `index.json` and `llms.txt` are English and unprefixed.
  `/ru/<name>/v0.1/` shows a Russian summary followed by the authoritative English text.
- A missing dictionary key fails the build; `pnpm test` fails on keys missing in either language or left
  untranslated. Terminology: `docs/glossary-ru.md`.
- Adding a language: add it to `LOCALES` in `packages/ui/src/lib/i18n.mjs` and add a `<locale>.json` beside every `en.json`.

## For tools and AI agents

- `https://openflange.org/<name>/v0.1/` (HTML, JSON-LD) and `https://openflange.org/<name>/v0.1.md` (raw Markdown).
- `https://openflange.org/schemas/<file>` (JSON Schema), `/llms.txt`, `/llms-full.txt` on .org; `/llms.txt` on .dev and .com.
- `https://openflange.com/index.json` and `/index.ndjson` (CORS open).

## Layout

```
packages/ui/          shared design system and i18n
sites/org|dev|com/    one Astro project each: astro.config.mjs, wrangler.jsonc, public/_headers, src/, test/
scripts/              build-site, serve (static preview server), screenshots, lighthouse, brand assets, test helpers
e2e/                  Playwright tests
docs/                 screenshots/ (four curated images), lighthouse.md, glossary-ru.md
DEPLOY.md             Cloudflare Workers static assets: manual and CI deploy, live checks
```

Licences: code Apache-2.0; documentation CC BY 4.0.
