// Runs the commands of every recipe (/recipes/<slug>/) against a real `openflange` binary and records the output.
//
//   OPENFLANGE_BIN=/path/to/openflange node scripts/recipes-run.mjs            # write test/fixtures/recipes/<slug>/transcript.json
//   OPENFLANGE_BIN=/path/to/openflange node scripts/recipes-run.mjs --check    # compare with the transcripts, write nothing
//   … node scripts/recipes-run.mjs <slug>…                                     # only these recipes
//
// Every command of src/content/recipes/index.mjs runs with /bin/sh, in order, in a fresh copy of
// test/fixtures/recipes/<slug>/files/ (under .test-dist/, never in the fixture). OPENFLANGE_GO (default
// ../../../openflange-go) names the checkout the binary was built from; its commit is recorded.
// Needs python3 on PATH for the recipes that say so; nothing here uses the network beyond 127.0.0.1.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FIXTURES = path.join(site, 'test/fixtures/recipes');
export const transcriptFile = (slug) => path.join(FIXTURES, slug, 'transcript.json');

/** Every file of a recipe, relative path -> text. */
export function recipeFiles(slug, dir = path.join(FIXTURES, slug, 'files'), base = dir, acc = {}) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) recipeFiles(slug, full, base, acc);
    else acc[path.relative(base, full).split(path.sep).join('/')] = fs.readFileSync(full, 'utf8');
  }
  return acc;
}

/** Run the commands of one recipe in a fresh copy of its files; returns { id: { command, exit, stdout, stderr, files? } }. */
export function runRecipe(bin, recipe, files = recipeFiles(recipe.slug)) {
  fs.mkdirSync(path.join(site, '.test-dist'), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(site, '.test-dist', `recipe-${recipe.slug}-`));
  const work = path.join(tmp, recipe.slug);
  const background = [];
  try {
    const binDir = path.join(tmp, '.bin');
    fs.mkdirSync(binDir);
    fs.symlinkSync(path.resolve(bin), path.join(binDir, 'openflange'));
    for (const [rel, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(work, rel)), { recursive: true });
      fs.writeFileSync(path.join(work, rel), text);
    }
    const out = {};
    for (const c of recipe.commands) {
      const r = spawnSync('/bin/sh', ['-c', c.command], { cwd: work, encoding: 'utf8', timeout: 60000,
        env: { PATH: `${binDir}:/usr/local/bin:/usr/bin:/bin`, NO_COLOR: '1', HOME: tmp, PYTHONDONTWRITEBYTECODE: '1' } });
      if (c.background) background.push(path.join(work, c.background));
      out[c.id] = { command: c.command, exit: r.status, stdout: r.stdout, stderr: r.stderr.replaceAll(work, '.'),
        ...(c.files ? { files: Object.fromEntries(c.files.map((f) => [f, fs.existsSync(path.join(work, f)) ? fs.readFileSync(path.join(work, f), 'utf8') : null])) } : {}) };
    }
    return out;
  } finally {
    // A command that failed half-way may have left its background process running: stop it whatever happened.
    for (const pidFile of background) {
      const pid = fs.existsSync(pidFile) ? Number(fs.readFileSync(pidFile, 'utf8').trim()) : 0;
      if (pid > 1) try { process.kill(pid); } catch { /* already stopped by the recipe's own last command */ }
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** Differences between a recorded run and a new one, ignoring what `stable` removes. Empty = the same. */
export function compareRuns(recorded, fresh, stable) {
  const problems = [];
  for (const [id, f] of Object.entries(fresh)) {
    const r = recorded[id];
    if (!r) { problems.push(`${id}: not recorded`); continue; }
    if (r.command !== f.command) problems.push(`${id}: command differs:\n--- recorded\n${r.command}\n--- now\n${f.command}`);
    if (r.exit !== f.exit) problems.push(`${id}: exit ${f.exit}, recorded ${r.exit}\n${f.stderr}`);
    for (const k of ['stdout', 'stderr']) if (stable(r[k]) !== stable(f[k])) problems.push(`${id}: ${k} differs:\n--- recorded\n${r[k]}\n--- now\n${f[k]}`);
    for (const [name, text] of Object.entries(f.files ?? {})) if (r.files?.[name] !== text) problems.push(`${id}: file ${name} differs:\n--- recorded\n${r.files?.[name]}\n--- now\n${text}`);
  }
  for (const id of Object.keys(recorded)) if (!(id in fresh)) problems.push(`${id}: recorded but no longer a command of the recipe`);
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bin = process.env.OPENFLANGE_BIN;
  if (!bin || !fs.existsSync(bin)) { console.error('recipes-run: set OPENFLANGE_BIN to an openflange binary'); process.exit(2); }
  process.chdir(site);
  const { RECIPES, stable } = await import('../src/content/recipes/index.mjs');
  const check = process.argv.includes('--check');
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const go = path.resolve(site, process.env.OPENFLANGE_GO || '../../../openflange-go');
  const git = spawnSync('git', ['-C', go, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  const commit = process.env.OPENFLANGE_COMMIT || (git.status === 0 ? git.stdout.trim() : null);
  const version = spawnSync(path.resolve(bin), ['version'], { encoding: 'utf8' }).stdout.trim();
  let failed = false;
  for (const recipe of RECIPES.filter((r) => only.length === 0 || only.includes(r.slug))) {
    const steps = runRecipe(bin, recipe);
    const problems = recipe.commands.filter((c) => steps[c.id].exit !== c.exit).map((c) => `${c.id}: exit ${steps[c.id].exit}, expected ${c.exit}\n${steps[c.id].stdout}${steps[c.id].stderr}`);
    if (check && problems.length === 0) problems.push(...compareRuns(JSON.parse(fs.readFileSync(transcriptFile(recipe.slug), 'utf8')).steps, steps, stable));
    if (problems.length) { failed = true; console.error(`recipes-run: ${recipe.slug}\n${problems.join('\n')}`); continue; }
    if (check) { console.log(`recipes-run: ${recipe.slug}: ${recipe.commands.length} commands match the transcript`); continue; }
    const record = { $comment: 'Generated by scripts/recipes-run.mjs from files/ and a real openflange binary. Do not edit by hand.', commit, version, steps };
    fs.writeFileSync(transcriptFile(recipe.slug), `${JSON.stringify(record, null, 2)}\n`);
    console.log(`recipes-run: ${recipe.slug}: recorded ${recipe.commands.length} commands`);
  }
  process.exit(failed ? 1 : 0);
}
