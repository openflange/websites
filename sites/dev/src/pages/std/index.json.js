// /std/index.json — the standard pipes as a machine-readable list, so other sites and tools can link each pipe.
// English, unprefixed (a machine file). An empty list when the specification repository was not available at build time.
import { loadStd, stdIndex } from '../../lib/std.mjs';
export const GET = () => {
  const std = loadStd();
  const body = { spec: `openflange.org/std/v${std.version}`, generatedFrom: 'https://github.com/openflange/spec/tree/main/std', available: std.available, pipes: stdIndex(std) };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
