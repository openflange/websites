import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Copy SPEC_DIR/schemas/**.json to /schemas/ in the build output so `$id` URLs resolve. */
export function copySchemas() {
  return {
    name: 'openflange-copy-schemas',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const specDir = path.resolve(process.cwd(), process.env.SPEC_DIR || '../../../spec');
        const src = path.join(specDir, 'schemas');
        const dest = path.join(fileURLToPath(dir), 'schemas');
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
        if (fs.existsSync(src)) walk(src, dest);
        logger.info(`schemas: copied ${n} file(s) from ${src}`);
      },
    },
  };
}
