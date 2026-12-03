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

/**
 * OpenVaultDB discovery document. Prepared in ovdb/well-known-openvaultdb.json but NOT published by default,
 * because the deployment it points at does not exist yet. Only with PUBLISH_OVDB_DISCOVERY=1 the file is copied
 * byte-for-byte to /.well-known/openvaultdb (no extension) and its headers are appended to the built _headers.
 */
export const OVDB_HEADERS = `/.well-known/openvaultdb
  Content-Type: application/json; charset=utf-8
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=300
`;
export function publishOvdbDiscovery() {
  return {
    name: 'openflange-ovdb-discovery',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        if (process.env.PUBLISH_OVDB_DISCOVERY !== '1') { logger.info('ovdb: discovery document not published (PUBLISH_OVDB_DISCOVERY is not 1)'); return; }
        const out = fileURLToPath(dir);
        const src = path.resolve(process.cwd(), 'ovdb/well-known-openvaultdb.json');
        JSON.parse(fs.readFileSync(src, 'utf8')); // a broken document fails the build
        fs.mkdirSync(path.join(out, '.well-known'), { recursive: true });
        fs.copyFileSync(src, path.join(out, '.well-known/openvaultdb'));
        const headers = path.join(out, '_headers');
        const cur = fs.existsSync(headers) ? fs.readFileSync(headers, 'utf8') : '';
        fs.writeFileSync(headers, `${cur}${cur.endsWith('\n') || !cur ? '' : '\n'}\n${OVDB_HEADERS}`);
        logger.info('ovdb: published /.well-known/openvaultdb and its headers');
      },
    },
  };
}
