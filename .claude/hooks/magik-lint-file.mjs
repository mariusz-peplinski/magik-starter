#!/usr/bin/env node
// Managed by `magik init` (magik-design-system 0.6.0). The next `magik init` overwrites local edits;
// delete this header line to keep your own version (init then leaves the file alone).
//
// Claude Code PostToolUse hook (matcher Edit|Write): checks the ONE file just edited and hands
// the design-system findings back to the model (exit 2 + stderr), so it fixes them in its next
// step instead of at the end. Findings of the project's other lint rules (an import not used yet,
// a name not defined yet) are left out: between two edits they are noise, and `npm run lint` and
// the Stop hook report them when the work is whole. It runs `magik doctor --file <file>` of the installed package; with a package that
// has no doctor yet it runs the project's own oxlint (JS/TS) or stylelint (CSS) instead.
//
// Hooks are feedback, not a barrier. The agent can edit this file and .claude/settings.json; the
// `permissions.deny` rules `magik init` adds (Edit(/.claude/**), Edit(/oxlint.config.mts), ...) slow
// that down but do not stop a shell command. The real gate is CI (.github/workflows/magik.yml),
// with the rule configuration coming from the installed package, outside the agent's reach.
//
// Behaviour:
// - reads the hook payload on stdin; Windows paths arrive with backslashes and are normalised;
// - reacts only to files with a lintable extension, inside the project, outside node_modules;
// - runs every tool by its resolved path with this Node (no npx: npx costs seconds per call);
// - prints at most MAX_FINDINGS findings, then a count; time-boxed (TIMEOUT_MS per tool);
// - fails open: a tool that is not installed or not configured, a crash or a timeout never
//   blocks the edit; it prints a note to stderr once per session (exit 1: shown to the user);
// - records the edited file for magik-stop.mjs (in the OS temp dir, keyed by session id).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PACKAGE = 'magik-design-system';
export const MAX_FINDINGS = 20;
export const TIMEOUT_MS = 20_000;
export const JS_EXT = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts']);
export const CSS_EXT = new Set(['.css', '.scss']);

/** The hook payload from stdin, or {} (no stdin, bad JSON). */
export function readPayload() {
  try {
    const text = readFileSync(0, 'utf8');
    return text.trim() ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

/** The project directory: CLAUDE_PROJECT_DIR, else the payload's cwd, else the process cwd. */
export const projectDirOf = (payload) => resolve(process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd());

/** `file` relative to `project` with forward slashes, or null when outside it or in node_modules. */
export function projectFile(project, file) {
  if (!file) return null;
  // backslashes are separators on Windows; on macOS and Linux the payload never contains them
  const abs = resolve(project, sep === '\\' ? String(file) : String(file).replace(/\\/g, '/'));
  const rel = relative(project, abs);
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null;
  const parts = rel.split(/[\\/]/);
  if (parts.includes('node_modules') || parts.includes('.git')) return null;
  return parts.join('/');
}

/** Which linter handles a file: 'oxlint', 'stylelint' or null. */
export function linterFor(rel) {
  const ext = extname(rel).toLowerCase();
  return JS_EXT.has(ext) ? 'oxlint' : CSS_EXT.has(ext) ? 'stylelint' : null;
}

/** Absolute path of a package's bin script, resolved from the project, or null. */
export function resolveBin(project, pkg, bin = pkg) {
  try {
    const req = createRequire(join(project, 'package.json'));
    const pkgJson = req.resolve(`${pkg}/package.json`);
    const field = JSON.parse(readFileSync(pkgJson, 'utf8')).bin;
    const rel = typeof field === 'string' ? field : field?.[bin];
    return rel ? resolve(dirname(pkgJson), rel) : null;
  } catch {
    return null;
  }
}

/** Root of the installed design-system package, or null. */
export function magikRoot(project) {
  try {
    return dirname(createRequire(join(project, 'package.json')).resolve(`${PACKAGE}/package.json`));
  } catch {
    const p = join(project, 'node_modules', PACKAGE);
    return existsSync(join(p, 'package.json')) ? p : null;
  }
}

/** bin/magik.mjs of the installed package when it has the `doctor` command, else null. */
export function doctorBin(project) {
  const root = magikRoot(project);
  return root && existsSync(join(root, 'tools', 'cli', 'commands', 'doctor.mjs')) ? join(root, 'bin', 'magik.mjs') : null;
}

/** True when the project has a config file for the linter (else its defaults would run). */
export function hasConfig(project, linter) {
  const names =
    linter === 'oxlint'
      ? ['oxlint.config.mts', 'oxlint.config.ts', 'oxlint.config.js', 'oxlint.config.mjs', '.oxlintrc.json', '.oxlintrc.jsonc']
      : ['stylelint.config.mjs', 'stylelint.config.js', 'stylelint.config.cjs', 'stylelint.config.ts', '.stylelintrc', '.stylelintrc.json', '.stylelintrc.js', '.stylelintrc.mjs', '.stylelintrc.cjs', '.stylelintrc.yaml', '.stylelintrc.yml'];
  if (names.some((n) => existsSync(join(project, n)))) return true;
  if (linter !== 'stylelint') return false;
  try {
    return Boolean(JSON.parse(readFileSync(join(project, 'package.json'), 'utf8')).stylelint);
  } catch {
    return false;
  }
}

/** Run a node script; `{ status, out }` or `{ error }`. */
function runNode(project, script, args, timeout) {
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: project,
    encoding: 'utf8',
    timeout,
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    windowsHide: true,
  });
  if (r.error) return { error: r.error.code === 'ETIMEDOUT' ? `timed out after ${Math.round(timeout / 1000)} s` : r.error.message };
  const prefix = project.endsWith(sep) ? project : project + sep;
  const lines = `${r.stdout ?? ''}\n${r.stderr ?? ''}`
    .split(/\r?\n/)
    .map((l) => (l.startsWith(prefix) ? l.slice(prefix.length).replace(/\\/g, '/') : l).trimEnd())
    .filter((l) => l.trim());
  return { status: r.status, lines };
}

/**
 * Run one linter; findings are its "file:line:col: message" lines, paths relative to the project.
 * @returns {{ ok: boolean, findings: string[], note?: string }} ok false = could not run (fail open)
 */
export function runLinter(project, linter, targets, { timeout = TIMEOUT_MS } = {}) {
  const bin = resolveBin(project, linter);
  if (!bin) return { ok: false, findings: [], note: `${linter} is not installed in this project (npm i -D ${linter}); that check was skipped.` };
  if (!hasConfig(project, linter)) return { ok: false, findings: [], note: `no ${linter} config in the project (run \`npx magik init --lint\`); that check was skipped.` };
  const args = linter === 'oxlint' ? ['--format', 'unix', ...targets] : ['--formatter', 'unix', '--allow-empty-input', ...targets];
  const r = runNode(project, bin, args, timeout);
  if (r.error) return { ok: false, findings: [], note: `${linter} ${r.error}; that check was skipped.` };
  const findings = r.lines.filter((l) => /^.+?:\d+:\d+: /.test(l));
  // a non-zero exit without findings is a crash or a config error, not a lint result
  if (!findings.length && r.status !== 0) return { ok: false, findings: [], note: `${linter} failed (${(r.lines[0] ?? `exit ${r.status}`).slice(0, 200)}); that check was skipped.` };
  return { ok: true, findings };
}

/**
 * Run `magik doctor <args>`: exit 0 clean, 1 findings (its output lines), anything else = could
 * not check (fail open).
 */
export function runDoctor(project, bin, args, { timeout = TIMEOUT_MS } = {}) {
  const r = runNode(project, bin, ['doctor', ...args], timeout);
  if (r.error) return { ok: false, findings: [], note: `magik doctor ${r.error}; that check was skipped.` };
  if (r.status === 0) return { ok: true, findings: [] };
  if (r.status === 1) return { ok: true, findings: r.lines };
  return { ok: false, findings: [], note: `magik doctor could not run (exit ${r.status}: ${(r.lines[0] ?? '').slice(0, 200)}); that check was skipped.` };
}

/** Rules that belong to the design system: its own, the three stock rules of its presets, its scanners. */
export const DS_RULE = /^(?:magik\/|magik-ts\/|doctor\/|scan-disables\b|no-restricted-imports$|react\/forbid-component-props$|typescript\/ban-ts-comment$|@typescript-eslint\/ban-ts-comment$)/;
const POSITIONAL = /^.+?:\d+:\d+:?\s+(\S+)/;

/**
 * Split output lines into the ones to hand back and a count of findings of other lint rules.
 * A line is such a finding when it has a position and a rule id that is not the design system's
 * (and no `magik/` id anywhere, for formats that put the rule last). Every other line is kept.
 */
export function designSystemFindings(lines) {
  const kept = [];
  let others = 0;
  for (const line of lines) {
    const m = POSITIONAL.exec(line);
    if (m && !DS_RULE.test(m[1]) && !/\bmagik\/[\w-]+/.test(line) && !/\b(?:no-restricted-imports|forbid-component-props|ban-ts-comment|scan-disables)\b/.test(line)) others++;
    else kept.push(line);
  }
  // only notes are left (no finding with a position): nothing for the model to fix now
  if (others && !kept.some((l) => POSITIONAL.test(l))) return { findings: [], others };
  return { findings: kept, others };
}

/** At most `max` findings, then a count of the rest. */
export function cap(findings, max = MAX_FINDINGS) {
  return findings.length <= max ? findings : [...findings.slice(0, max), `... and ${findings.length - max} more`];
}

// Per-session state in the OS temp dir (never in the project): edits counted, notes shown.
const stateFile = (payload) => join(tmpdir(), 'magik-claude-hooks', `${String(payload.session_id || 'no-session').replace(/[^\w.-]/g, '_')}.json`);

export function readState(payload) {
  const empty = { edits: 0, checkedAt: 0, files: [], notes: [] };
  try {
    return { ...empty, ...JSON.parse(readFileSync(stateFile(payload), 'utf8')) };
  } catch {
    return empty;
  }
}

export function writeState(payload, state) {
  try {
    const f = stateFile(payload);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, JSON.stringify(state));
  } catch {
    /* state is a convenience; never fail the hook on it */
  }
}

/** A fail-open note: once per session and text, exit 1 (shown to the user, does not block). */
export function noteOnce(payload, state, note) {
  if (state.notes.includes(note)) return 0;
  state.notes.push(note);
  writeState(payload, state);
  process.stderr.write(`magik hook: ${note}\n`);
  return 1;
}

export function main() {
  const payload = readPayload();
  const project = projectDirOf(payload);
  const input = payload.tool_input ?? {};
  const rel = projectFile(project, input.file_path ?? input.notebook_path);
  if (!rel) return 0;
  const linter = linterFor(rel);
  if (!linter) return 0;
  const state = readState(payload);
  state.edits += 1;
  if (!state.files.includes(rel)) state.files.push(rel);
  writeState(payload, state);
  if (!existsSync(join(project, rel))) return 0; // deleted or renamed since
  const doctor = doctorBin(project);
  const tool = doctor ? 'magik doctor' : linter;
  const r = doctor ? runDoctor(project, doctor, ['--file', rel]) : runLinter(project, linter, [rel]);
  if (!r.ok) return noteOnce(payload, state, r.note);
  const { findings, others } = designSystemFindings(r.findings);
  if (!findings.length) return 0;
  process.stderr.write(
    [
      `Magik check (${tool}) of ${rel}: fix these now; do not disable the rule.`,
      ...cap(findings),
      ...(others ? [`(${others} finding${others === 1 ? '' : 's'} of other lint rules in this file not shown: \`npm run lint\`)`] : []),
      '',
    ].join('\n'),
  );
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main();
}
