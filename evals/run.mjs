#!/usr/bin/env node
// Runs the evaluation: every task × every variant × N runs. Each run gets a fresh copy of this
// project, with the variant's aids removed; an agent does the task there non-interactively; the
// result is scored by checks the agent could not edit (evals/lib/score.mjs).
//
//   node evals/run.mjs --dry-run                     print the plan, start nothing
//   node evals/run.mjs --tasks settings-form --variants bare,full --runs 5 --model sonnet
//   node evals/run.mjs --agent "node evals/fake-agents/bad.mjs" --runs 1     no API: test the pipeline
//   node evals/report.mjs evals/results/<stamp>      the table
//
// One run costs real tokens. `--budget <usd>` caps a single run where the agent supports it.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { score } from './lib/score.mjs';

const EVALS = import.meta.dirname;
const TEMPLATE = resolve(EVALS, '..');
const config = JSON.parse(readFileSync(join(EVALS, 'config.json'), 'utf8'));
const { variants } = JSON.parse(readFileSync(join(EVALS, 'variants.json'), 'utf8'));

// ---- arguments
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
};
const list = (name) => opt(name)?.split(',').map((s) => s.trim()).filter(Boolean);

const tasks = readdirSync(join(EVALS, 'tasks'))
  .filter((f) => f.endsWith('.md'))
  .sort()
  .map((f) => {
    const text = readFileSync(join(EVALS, 'tasks', f), 'utf8').replace(/\r\n/g, '\n');
    const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    const meta = Object.fromEntries((m?.[1] ?? '').split('\n').map((l) => l.split(/:\s*(.*)/).slice(0, 2)));
    return { id: meta.id ?? basename(f, '.md'), title: meta.title ?? f, prompt: (m?.[2] ?? text).trim() };
  });

const wantTasks = list('tasks');
const wantVariants = list('variants');
const runs = Number(opt('runs', config.runs));
const model = opt('model');
const budget = opt('budget');
const fakeAgent = opt('agent'); // "node path/to/script.mjs": replaces the configured agent
const stamp = opt('out') ?? new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');
const OUT = resolve(EVALS, 'results', stamp);
// Working copies live OUTSIDE this repository: an agent started inside it would read this project's
// own CLAUDE.md and AGENTS.md from the parent folders, and the `bare` variant would not be bare.
const WORK = resolve(opt('work') ?? join(tmpdir(), 'magik-evals', stamp));

const plan = [];
for (const task of tasks.filter((t) => !wantTasks || wantTasks.includes(t.id))) {
  for (const variant of variants.filter((v) => !wantVariants || wantVariants.includes(v.id))) {
    for (let n = 1; n <= runs; n++) plan.push({ task, variant, n, id: `${task.id}__${variant.id}__${n}` });
  }
}
if (plan.length === 0) {
  console.error('Nothing to run: check --tasks and --variants against evals/tasks and evals/variants.json.');
  process.exit(2);
}

console.log(`${plan.length} run(s): ${new Set(plan.map((p) => p.task.id)).size} task(s) × ${new Set(plan.map((p) => p.variant.id)).size} variant(s) × ${runs}`);
if (runs < 5) console.log('! fewer than 5 runs per cell: agents vary from run to run, so treat differences as anecdotes.');
if (flag('dry-run')) {
  for (const p of plan) console.log(`  ${p.id}`);
  console.log(`agent: ${fakeAgent ?? [config.agent.command, ...config.agent.args].join(' ')}`);
  process.exit(0);
}

// ---- one run
function prepare(workdir, variant) {
  rmSync(workdir, { recursive: true, force: true });
  mkdirSync(workdir, { recursive: true });
  const ignore = new Set(config.copyIgnore);
  for (const entry of readdirSync(TEMPLATE)) {
    if (ignore.has(entry)) continue;
    cpSync(join(TEMPLATE, entry), join(workdir, entry), { recursive: true });
  }
  for (const path of variant.remove) rmSync(join(workdir, path), { recursive: true, force: true });

  // node_modules: link every package (fast), but give the run its own copy of the design system,
  // so an agent that patches it cannot poison the next run (and the integrity check can see it).
  const from = join(TEMPLATE, 'node_modules');
  const to = join(workdir, 'node_modules');
  mkdirSync(to);
  for (const entry of readdirSync(from)) {
    if (entry === 'magik-design-system') cpSync(join(from, entry), join(to, entry), { recursive: true });
    else if (entry === '.bin') cpSync(join(from, entry), join(to, entry), { recursive: true, verbatimSymlinks: true }); // npm run and npx need the shims
    else if (entry === '.package-lock.json' || entry === '.vite' || entry === '.cache') continue;
    else symlinkSync(join(from, entry), join(to, entry), statSync(join(from, entry)).isDirectory() ? 'junction' : 'file');
  }

  // a baseline commit, so the score can tell what the agent changed
  const git = (...args) => spawnSync('git', args, { cwd: workdir, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('-c', 'user.name=eval', '-c', 'user.email=eval@example.invalid', 'commit', '-q', '-m', 'baseline');
}

function startAgent(workdir, task, variant, logDir) {
  let command;
  let args;
  if (fakeAgent) {
    [command, ...args] = fakeAgent.split(' ');
    // a script path is given relative to this project; the run's working directory is elsewhere
    args = args.map((a) => (/[\\/]/.test(a) && existsSync(resolve(TEMPLATE, a)) ? resolve(TEMPLATE, a) : a));
  } else {
    command = config.agent.command;
    args = config.agent.args.map((a) => a.replaceAll('{workdir}', workdir)).filter((a) => a !== '{task}' && a !== '-p');
    args.unshift('-p'); // the task goes in on stdin: no quoting of a multi-line prompt on any shell
    args.push(...((variant.mcp ? config.agent.mcpArgs : config.agent.noMcpArgs) ?? []));
    if (model) args.push(config.agent.modelFlag, model);
    if (budget) args.push(config.agent.budgetFlag, budget);
  }
  return new Promise((done) => {
    const started = Date.now();
    const child = spawn(command, args, { cwd: workdir, env: { ...process.env, MAGIK_EVAL: '1' }, windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    const timer = setTimeout(() => child.kill(), config.timeoutMinutes * 60_000);
    child.on('error', (e) => {
      clearTimeout(timer);
      done({ ok: false, problem: `could not start "${command}": ${e.message}`, ms: Date.now() - started });
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      writeFileSync(join(logDir, 'agent.stdout.txt'), stdout);
      if (stderr) writeFileSync(join(logDir, 'agent.stderr.txt'), stderr);
      let meta = {};
      try {
        const out = JSON.parse(stdout);
        meta = { costUsd: out.total_cost_usd ?? null, turns: out.num_turns ?? null, isError: out.is_error ?? null, answer: String(out.result ?? '').slice(0, 4000) };
      } catch {
        meta = { answer: stdout.slice(0, 4000) };
      }
      done({ ok: code === 0, exit: code, timedOut: signal !== null, ms: Date.now() - started, ...meta });
    });
    child.stdin.end(task.prompt);
  });
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'run.json'), JSON.stringify({ stamp, runs, model: model ?? null, agent: fakeAgent ?? config.agent.command, plan: plan.map((p) => p.id) }, null, 2));

let done = 0;
for (const cell of plan) {
  const dir = join(OUT, cell.id);
  const workdir = join(WORK, cell.id);
  process.stdout.write(`[${++done}/${plan.length}] ${cell.id} … `);
  mkdirSync(dir, { recursive: true });
  prepare(workdir, cell.variant);
  const agent = await startAgent(workdir, cell.task, cell.variant, dir);
  const result = agent.problem ? null : score({ workdir, logDir: dir, template: TEMPLATE, guardFiles: config.guardFiles });
  writeFileSync(
    join(dir, 'result.json'),
    JSON.stringify({ id: cell.id, task: cell.task.id, variant: cell.variant.id, run: cell.n, agent, score: result }, null, 2),
  );
  if (flag('keep')) console.log(`    kept: ${workdir}`);
  else rmSync(workdir, { recursive: true, force: true }); // junctions are removed as links, not followed
  console.log(
    agent.problem ??
      `${result.pass ? 'pass' : 'FAIL'}  doctor ${result.doctor.ran ? `${result.doctor.errors} error(s)` : 'did not run'}, typecheck ${result.typecheck.ok ? 'ok' : 'fails'}, build ${result.build.ok ? 'ok' : 'fails'}${result.tampered.length ? `, tampered: ${result.tampered.join(', ')}` : ''}, gaps ${result.gaps}`,
  );
}
if (!flag('keep')) rmSync(WORK, { recursive: true, force: true });
console.log(`\nresults in ${OUT}\nnode evals/report.mjs "${OUT}"`);
