// Where the standard-library manifests are read from at build time. Dependency-free on purpose: astro.config.mjs,
// the pages, the verification script and the tests all import this file.
import fs from 'node:fs';
import path from 'node:path';

/** STD_DIR env (absolute, or relative to the site directory). Default: ../../../spec/std/0.1 */
export const STD_DIR = path.resolve(process.cwd(), process.env.STD_DIR || '../../../spec/std/0.1');
/** STD_SPEC env: the normative Markdown document the grouping and anchors are derived from. */
export const stdSpecFile = (dir = STD_DIR) =>
  process.env.STD_SPEC ? path.resolve(process.cwd(), process.env.STD_SPEC) : path.resolve(dir, `../../specs/std/v${stdVersion(dir)}.md`);
/** The standard library version is the directory name (std/0.1). */
export const stdVersion = (dir = STD_DIR) => (/^\d+(\.\d+)*$/.test(path.basename(dir)) ? path.basename(dir) : '0.1');

const NAME_RE = /^[a-z0-9][a-z0-9-]*$/;
/** One pipe per directory that holds an OPENFLANGE.md. Sorted; a missing STD_DIR is an empty list, never an error. */
export function stdNames(dir = STD_DIR) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  return entries
    .filter((e) => e.isDirectory() && NAME_RE.test(e.name) && e.name !== 'ru' && fs.existsSync(path.join(dir, e.name, 'OPENFLANGE.md')))
    .map((e) => e.name)
    .sort();
}
export const stdAvailable = (dir = STD_DIR) => stdNames(dir).length > 0;
