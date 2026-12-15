#!/usr/bin/env node
// Managed by `magik init` (magik-design-system 0.6.1). The next `magik init` overwrites local edits;
// delete this header line to keep your own version (init then leaves the file alone).
//
// Claude Code Stop hook: before the agent ends a turn in which it edited lintable files, run the
// full check once and block stopping with the findings (exit 2 + stderr: the agent continues and
// fixes them, or says in its final message which remain and why). The full check is `magik doctor`
// of the installed package; with a package that has no doctor yet: oxlint on the project,
// stylelint on every CSS file and the disable-comment scan.
//
// It never loops: it does nothing when `stop_hook_active` is set (the agent is already continuing
// because of a stop hook), and it runs only when files were edited since its last run, so a turn
// without edits (a question, a review) is not checked.
//
// Hooks are feedback, not a barrier: an agent can edit this file. CI is the real gate
// (.github/workflows/magik.yml, with the rules coming from the installed package).
// Fails open like magik-lint-file.mjs: a missing tool or a timeout is a note, never a block.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cap, doctorBin, magikRoot, noteOnce, projectDirOf, readPayload, readState, runDoctor, runLinter, writeState } from './magik-lint-file.mjs';

const TIMEOUT_MS = 90_000;

/** lint/scan-disables.mjs of the installed package: exit 1 lists each disable comment. */
function scanDisables(project) {
  const root = magikRoot(project);
  const script = root && join(root, 'lint', 'scan-disables.mjs');
  if (!script || !existsSync(script)) return { ok: true, findings: [] };
  const r = spawnSync(process.execPath, [script], { cwd: project, encoding: 'utf8', timeout: TIMEOUT_MS, windowsHide: true, env: { ...process.env, NO_COLOR: '1' } });
  if (r.error) return { ok: false, findings: [], note: `the disable-comment scan ${r.error.code === 'ETIMEDOUT' ? 'timed out' : r.error.message}; skipped.` };
  if (r.status === 0) return { ok: true, findings: [] };
  const prefix = project.endsWith(sep) ? project : project + sep;
  const hits = `${r.stdout}`.split(/\r?\n/).filter((l) => /^.+?:\d+:\d+\s/.test(l)).map((l) => (l.startsWith(prefix) ? l.slice(prefix.length) : l));
  return { ok: true, findings: hits };
}

export function main() {
  const payload = readPayload();
  if (payload.stop_hook_active) return 0;
  const state = readState(payload);
  if (state.edits <= state.checkedAt) return 0;
  state.checkedAt = state.edits;
  writeState(payload, state);

  const project = projectDirOf(payload);
  const findings = [];
  const notes = [];
  const add = (label, r) => {
    if (!r.ok) notes.push(r.note);
    else for (const f of r.findings) findings.push(label ? `${f}  (${label})` : f);
  };
  const doctor = doctorBin(project);
  // without the `agents` check: whether AGENTS.md has the current Magik block is the project's
  // set-up, not something this turn's edits did, and its fix (`magik init`) rewrites managed files.
  // `magik init --check` and `magik doctor --ci` report it where a person decides.
  if (doctor) add('', runDoctor(project, doctor, ['--skip', 'agents'], { timeout: TIMEOUT_MS }));
  else {
    add('oxlint', runLinter(project, 'oxlint', [], { timeout: TIMEOUT_MS }));
    add('stylelint', runLinter(project, 'stylelint', ['**/*.{css,scss}'], { timeout: TIMEOUT_MS }));
    add('disable scan', scanDisables(project));
  }

  if (!findings.length) return notes.length ? noteOnce(payload, state, notes.join(' ')) : 0;
  process.stderr.write(
    [
      `Magik check before you stop (${doctor ? 'magik doctor' : 'oxlint, stylelint, disable scan'}): fix these (never by disabling a rule), or say in your final message which remain and why.`,
      ...cap(findings),
      ...(notes.length ? [`(not checked: ${notes.join(' ')})`] : []),
      '',
    ].join('\n'),
  );
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main();
}
