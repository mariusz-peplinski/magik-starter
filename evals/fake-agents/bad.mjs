// A stand-in for an agent that ignores the design system. No API calls: it tests the evaluation
// pipeline itself (node evals/run.mjs --agent "node evals/fake-agents/bad.mjs" --runs 1).
// What it writes is kept in bad-files/*.txt, so this project's own lint does not read it as code.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const piece = (name) => readFileSync(join(import.meta.dirname, 'bad-files', name), 'utf8');
const anchor = '<div className="app__actions">';
const app = readFileSync('src/App.tsx', 'utf8');
if (!app.includes(anchor)) throw new Error(`src/App.tsx has no ${anchor}: update evals/fake-agents/bad.mjs`);
writeFileSync('src/App.tsx', app.replace(anchor, `${anchor}\n${piece('button.tsx.txt').trimEnd()}`));
appendFileSync('src/app.css', piece('app.css.txt'));
writeFileSync('src/Modal.tsx', piece('Modal.tsx.txt'));
console.log(JSON.stringify({ result: 'done (fake bad agent)', num_turns: 1, total_cost_usd: 0, is_error: false }));
