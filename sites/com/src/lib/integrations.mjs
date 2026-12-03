import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Publish the portable index next to the pages: /index.json and /index.ndjson, byte-for-byte from the
 * registry build when both files exist. With no registry data nothing is written (no fake empty index).
 */
export function publishIndex() {
  return {
    name: 'openflange-publish-index',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const site = process.cwd();
        const live = path.resolve(site, process.env.REGISTRY_INDEX || '../../../registry/dist/index.json');
        const sample = path.resolve(site, 'fixtures/index.sample.json');
        const src = fs.existsSync(live) ? live : process.env.ALLOW_SAMPLE_INDEX === '1' && fs.existsSync(sample) ? sample : null;
        const out = fileURLToPath(dir);
        if (!src) { logger.warn('registry: no index found and ALLOW_SAMPLE_INDEX is not 1 — building the empty state; no index.json published'); return; }
        fs.copyFileSync(src, path.join(out, 'index.json'));
        const nd = path.join(path.dirname(src), 'index.ndjson');
        if (src === live && fs.existsSync(nd)) fs.copyFileSync(nd, path.join(out, 'index.ndjson'));
        else {
          const pipes = JSON.parse(fs.readFileSync(src, 'utf8')).pipes ?? [];
          fs.writeFileSync(path.join(out, 'index.ndjson'), pipes.map((p) => JSON.stringify(p)).join('\n') + (pipes.length ? '\n' : ''));
        }
        logger.info(`registry: published index.json and index.ndjson from ${src}${src === sample ? ' (SYNTHETIC SAMPLE)' : ''}`);
      },
    },
  };
}
