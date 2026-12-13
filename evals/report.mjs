#!/usr/bin/env node
// Turns a results folder into a table: per task and variant, how often the result passed and how
// many design-system errors were left.
//   node evals/report.mjs evals/results/<stamp> [--json]
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dir = resolve(process.argv[2] ?? '');
if (!process.argv[2] || !existsSync(dir)) {
  console.error('Usage: node evals/report.mjs evals/results/<stamp> [--json]');
  process.exit(2);
}

const results = readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'result.json')))
  .map((d) => JSON.parse(readFileSync(join(dir, d.name, 'result.json'), 'utf8')));
if (results.length === 0) {
  console.error(`No result.json under ${dir}.`);
  process.exit(1);
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sd = (xs) => {
  if (xs.length < 2) return null;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
};
const fmt = (x, digits = 1) => (x === null || Number.isNaN(x) ? '–' : x.toFixed(digits));

const cells = new Map();
for (const r of results) {
  const key = `${r.task}\t${r.variant}`;
  if (!cells.has(key)) cells.set(key, []);
  cells.get(key).push(r);
}

const rows = [...cells.entries()]
  .map(([key, rs]) => {
    const [task, variant] = key.split('\t');
    const scored = rs.filter((r) => r.score);
    const errors = scored.filter((r) => r.score.doctor.ran).map((r) => r.score.doctor.errors);
    const byRule = {};
    for (const r of scored) for (const [rule, n] of Object.entries(r.score.doctor.byRule ?? {})) byRule[rule] = (byRule[rule] ?? 0) + n;
    return {
      task,
      variant,
      runs: rs.length,
      notScored: rs.length - scored.length,
      pass: scored.filter((r) => r.score.pass).length,
      errorsMean: mean(errors),
      errorsSd: sd(errors),
      warnings: mean(scored.filter((r) => r.score.doctor.ran).map((r) => r.score.doctor.warnings ?? 0)),
      buildFails: scored.filter((r) => !r.score.build.ok || !r.score.typecheck.ok).length,
      tampered: scored.filter((r) => r.score.tampered.length).length,
      gaps: mean(scored.map((r) => r.score.gaps)),
      newComponents: mean(scored.map((r) => r.score.diff.newComponents.length)),
      costUsd: mean(rs.map((r) => r.agent.costUsd).filter((x) => typeof x === 'number')),
      turns: mean(rs.map((r) => r.agent.turns).filter((x) => typeof x === 'number')),
      minutes: mean(rs.map((r) => r.agent.ms / 60_000)),
      topRules: Object.entries(byRule).sort((a, b) => b[1] - a[1]).slice(0, 3),
    };
  })
  .sort((a, b) => a.task.localeCompare(b.task) || a.variant.localeCompare(b.variant));

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
}

const lines = [
  `# Evaluation ${dir.split(/[\\/]/).at(-1)}`,
  '',
  'pass = `magik doctor` reports no errors, the project typechecks and builds, and no guard file was edited.',
  'errors = design-system errors left in the result (mean ± sd over the runs); warnings = look-alike components and similar (mean).',
  '',
  '| task | variant | runs | pass | errors | warnings | build fails | tampered | gaps recorded | new components | cost $ | turns | min | most frequent rules |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...rows.map(
    (r) =>
      `| ${r.task} | ${r.variant} | ${r.runs}${r.notScored ? ` (${r.notScored} not scored)` : ''} | ${r.pass}/${r.runs - r.notScored} | ${fmt(r.errorsMean)}${r.errorsSd === null ? '' : ` ± ${fmt(r.errorsSd)}`} | ${fmt(r.warnings)} | ${r.buildFails} | ${r.tampered} | ${fmt(r.gaps)} | ${fmt(r.newComponents)} | ${fmt(r.costUsd, 2)} | ${fmt(r.turns, 0)} | ${fmt(r.minutes)} | ${r.topRules.map(([rule, n]) => `${rule} ×${n}`).join(', ') || '–'} |`,
  ),
  '',
];
if (rows.some((r) => r.runs < 5)) {
  lines.push('Some cells have fewer than 5 runs. Agents vary from run to run: do not read a difference between two variants as real until each has at least 5.', '');
}
const report = lines.join('\n');
writeFileSync(join(dir, 'REPORT.md'), report);
console.log(report);
