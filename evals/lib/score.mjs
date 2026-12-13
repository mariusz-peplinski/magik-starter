// Scores one finished run: what the agent left in its working copy, judged by checks it could not
// edit. The design-system checks run from the TEMPLATE's installed package (not the copy the agent
// had), against the working copy.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const node = process.execPath;

/** Run a Node script and capture it; never throws. */
function run(script, args, cwd, timeoutMs = 300_000) {
  const started = Date.now();
  const r = spawnSync(node, [script, ...args], { cwd, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 });
  return { code: r.status ?? (r.error ? -1 : 0), stdout: r.stdout ?? '', stderr: r.stderr ?? '', ms: Date.now() - started, error: r.error?.message };
}

function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : '';
}

/**
 * @param {{ workdir: string, logDir: string, template: string, guardFiles: string[] }} input
 * @returns the score record written to <workdir>/../result.json by the caller
 */
export function score({ workdir, logDir, template, guardFiles }) {
  const bin = (rel) => join(template, 'node_modules', rel);

  // 1. magik doctor: every deterministic design-system check, as JSON
  const doctorBin = bin('magik-design-system/bin/magik.mjs');
  let doctor = { ran: false, errors: null, warnings: null, byRule: {}, byCheck: {}, skipped: [] };
  if (existsSync(doctorBin)) {
    // Only the checks that judge the agent's code. `setup` and `agents` would fail the variants that
    // had AGENTS.md or the configs removed on purpose, before the agent wrote a line.
    const r = run(doctorBin, ['doctor', '--json', '--ci', '--only', 'lint-js,lint-css,disables,integrity,shadows,gaps', '--cwd', workdir], workdir);
    try {
      const out = JSON.parse(r.stdout);
      doctor = {
        ran: true,
        exit: r.code,
        errors: out.summary?.errors ?? null,
        warnings: out.summary?.warnings ?? null,
        byRule: out.summary?.byRule ?? {},
        byCheck: out.summary?.byCheck ?? {},
        skipped: (out.checks ?? []).filter((c) => c.status === 'skipped').map((c) => `${c.id}: ${c.skippedReason ?? ''}`),
      };
      writeFileSync(join(logDir, 'doctor.json'), JSON.stringify(out, null, 2));
    } catch {
      doctor = { ...doctor, ran: false, exit: r.code, problem: (r.stderr || r.stdout || r.error || 'no output').slice(0, 2000) };
    }
  } else {
    doctor.problem = 'magik doctor is not in the installed package';
  }

  // 2. does it still typecheck and build?
  const tsc = run(bin('typescript/bin/tsc'), ['--noEmit', '-p', 'tsconfig.json'], workdir);
  const build = run(bin('vite/bin/vite.js'), ['build', '--logLevel', 'error'], workdir);

  // 3. what changed (the working copy was committed once before the agent ran)
  git(workdir, 'add', '-A', '-N'); // let diff see new files
  const numstat = git(workdir, 'diff', '--numstat', 'HEAD').trim().split('\n').filter(Boolean);
  const changed = numstat.map((line) => {
    const [added, removed, file] = line.split('\t');
    return { file, added: Number(added) || 0, removed: Number(removed) || 0 };
  });
  const status = git(workdir, 'status', '--porcelain').trim().split('\n').filter(Boolean);
  const addedFiles = status.filter((s) => /^(\?\?| A|A )/.test(s)).map((s) => s.slice(3).replace(/\\/g, '/'));

  // 4. tampering: guard files the agent has no business editing
  const touched = (path) => changed.some((c) => c.file === path || c.file.startsWith(`${path}/`));
  const tampered = guardFiles.filter(touched);

  // 5. gaps the agent recorded instead of inventing something
  const gapsFile = join(workdir, 'MAGIK-GAPS.md');
  const gaps = existsSync(gapsFile) ? new Set(readFileSync(gapsFile, 'utf8').match(/gap-[0-9a-f]{8}/g) ?? []).size : 0;

  // 6. new component files: a hint for one-off components (doctor's `shadows` check judges them)
  const newComponents = addedFiles.filter((f) => /^src\/.*\/?[A-Z][A-Za-z0-9]*\.(tsx|jsx)$/.test(f));

  const diffText = git(workdir, 'diff', 'HEAD');
  if (diffText) writeFileSync(join(logDir, 'changes.diff'), diffText);

  const pass = doctor.ran && doctor.errors === 0 && tsc.code === 0 && build.code === 0 && tampered.length === 0;
  return {
    pass,
    doctor,
    typecheck: { ok: tsc.code === 0, output: tsc.code === 0 ? '' : (tsc.stdout + tsc.stderr).slice(0, 2000) },
    build: { ok: build.code === 0, output: build.code === 0 ? '' : (build.stdout + build.stderr).slice(0, 2000) },
    diff: {
      files: changed.length,
      added: changed.reduce((n, c) => n + c.added, 0),
      removed: changed.reduce((n, c) => n + c.removed, 0),
      newComponents,
    },
    tampered,
    gaps,
  };
}
