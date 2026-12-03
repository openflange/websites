import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { LOCALES, DEFAULT_LOCALE } from '@openflange/ui/lib/i18n.mjs';

// Locales that live under a URL prefix (English is at the root).
const PREFIXED_LOCALES = LOCALES.filter((l) => l !== DEFAULT_LOCALE);

/**
 * After the build:
 *  - copy SPEC_DIR/schemas/**.json to /schemas/ so `$id` URLs resolve;
 *  - write _redirects (old /specs/<name>/<version>/ paths, /<name>/latest), with the same rules under /ru/;
 *  - extend _headers with a text/markdown + CORS entry for every /<name>/<version>.md, /<doc>.md and /rfcs/<slug>.md.
 */
export function specSiteFiles() {
  return {
    name: 'openflange-spec-site-files',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        const specDir = path.resolve(process.cwd(), process.env.SPEC_DIR || '../../../spec');

        const src = path.join(specDir, 'schemas');
        let n = 0;
        const walk = (from, to) => {
          for (const e of fs.readdirSync(from, { withFileTypes: true })) {
            if (e.name.startsWith('.')) continue;
            if (e.isDirectory()) walk(path.join(from, e.name), path.join(to, e.name));
            else if (e.isFile() && e.name.endsWith('.json')) {
              fs.mkdirSync(to, { recursive: true });
              fs.copyFileSync(path.join(from, e.name), path.join(to, e.name));
              n++;
            }
          }
        };
        if (fs.existsSync(src)) walk(src, path.join(out, 'schemas'));
        logger.info(`schemas: copied ${n} file(s) from ${src}`);

        // Every identifier directory in the output that has version pages.
        const ids = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/data/identifiers.json'), 'utf8')).identifiers;
        const names = new Set(Object.keys(ids));
        const specsRoot = path.join(specDir, 'specs');
        if (fs.existsSync(specsRoot)) for (const d of fs.readdirSync(specsRoot)) if (/^[a-z0-9][a-z0-9-]*$/.test(d) && fs.statSync(path.join(specsRoot, d)).isDirectory()) names.add(d);
        const redirects = ['# Generated at build time. Same-domain redirects only.'];
        const headers = [];
        for (const prefix of ['', ...PREFIXED_LOCALES.map((l) => `/${l}`)]) {
          for (const name of names) {
            const dirPath = path.join(out, prefix, name);
            if (!fs.existsSync(dirPath)) continue;
            const versions = fs.readdirSync(dirPath).filter((f) => /^v\d+(\.\d+)*$/.test(f));
            const latest = versions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
            for (const v of versions) {
              redirects.push(`${prefix}/specs/${name}/${v} ${prefix}/${name}/${v}/ 301`, `${prefix}/specs/${name}/${v}/ ${prefix}/${name}/${v}/ 301`);
              // Raw Markdown exists once, in English, without a locale prefix.
              if (!prefix && fs.existsSync(path.join(dirPath, `${v}.md`))) headers.push(`/${name}/${v}.md\n  Content-Type: text/markdown; charset=utf-8\n  Access-Control-Allow-Origin: *\n  Cache-Control: public, max-age=300\n`);
            }
            redirects.push(`${prefix}/specs/${name} ${prefix}/${name}/ 301`, `${prefix}/specs/${name}/ ${prefix}/${name}/ 301`);
            if (latest) redirects.push(`${prefix}/${name}/latest ${prefix}/${name}/${latest}/ 302`, `${prefix}/${name}/latest/ ${prefix}/${name}/${latest}/ 302`);
          }
        }
        // Raw Markdown of the other documents rendered from the specification repository: root documents
        // (/governance.md, /changelog.md …) and RFCs (/rfcs/<slug>.md). Same headers as the specifications.
        const mdHeader = (url) => `${url}\n  Content-Type: text/markdown; charset=utf-8\n  Access-Control-Allow-Origin: *\n  Cache-Control: public, max-age=300\n`;
        const mdIn = (dir) => (fs.existsSync(path.join(out, dir)) ? fs.readdirSync(path.join(out, dir)).filter((f) => f.endsWith('.md')).sort().map((f) => `${dir ? `/${dir}` : ''}/${f}`) : []);
        for (const url of [...mdIn(''), ...mdIn('rfcs')]) headers.push(mdHeader(url));
        fs.writeFileSync(path.join(out, '_redirects'), redirects.join('\n') + '\n');
        const hp = path.join(out, '_headers');
        fs.writeFileSync(hp, fs.readFileSync(hp, 'utf8').trimEnd() + '\n\n# Generated: raw Markdown of each specification, root document and RFC\n' + headers.join('\n'));
        logger.info(`wrote _redirects (${redirects.length - 1} rules) and ${headers.length} Markdown header entries`);
      },
    },
  };
}
