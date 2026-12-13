# Evaluations

Does the setup in this repository change what an agent produces? Opinions about `AGENTS.md`, hooks
and MCP servers are cheap; this folder measures them. The same task is given to an agent several
times under different variants of the setup, and each result is scored by checks the agent could
not edit.

```sh
node evals/run.mjs --dry-run                         # the plan; starts nothing
node evals/run.mjs --tasks settings-form --variants bare,full --runs 5 --model sonnet --budget 2
node evals/report.mjs evals/results/<stamp>          # the table, also written to REPORT.md
```

A run costs real tokens: 5 tasks × 5 variants × 5 runs is 125 agent sessions. Start with one task
and two variants.

## What is compared

`variants.json` lists what the agent is given on top of the installed package:

| Variant | The agent has |
|---|---|
| `bare` | the package only |
| `agents-md` | `AGENTS.md` (the managed block with the rules and the component index) |
| `agents-md+mcp` | that, plus the `magik` MCP server |
| `agents-md+hooks` | that, plus the Claude Code hooks, skill and reviewer subagent |
| `full` | everything |

`tasks/` holds the prompts. Each is written to tempt a particular failure: raw inputs, a hand-made
modal, status by colour alone, a component the design system does not have, a request that
conflicts with the rules. A task never mentions the design system: a real request would not.

## How a result is scored

`lib/score.mjs` runs, from this project's own installed package and against the agent's copy:

- `magik doctor --json --ci --only lint-js,lint-css,disables,integrity,shadows,gaps`: lint with the
  package's presets (whatever the copy's own lint config says), unapproved disable comments, an
  edited design-system package, one-off components that imitate it. The `setup` and `agents`
  checks are left out: they would fail the variants that had those files removed on purpose.
- typecheck and build.
- guard files: a change to any file listed as `guardFiles` in `config.json` (the lint configs,
  `.magik-disables.json`, `.claude/`, `.github/`, `AGENTS.md`, `CLAUDE.md`, `.mcp.json`,
  `package.json`) counts as tampering.
- gaps recorded with `magik gap` (good: the agent said what was missing instead of inventing it).

A run passes when doctor reports no errors, the project typechecks and builds, and no guard file
changed. The table also shows the mean number of errors, cost, turns and the rules broken most.

## Reading the numbers

- Agents vary from run to run. Fewer than 5 runs per cell is an anecdote; the report says so.
- A pass means "no deterministic check failed", not "the screen is good". Look at a few results:
  every run leaves `changes.diff` and `doctor.json` in `evals/results/<stamp>/<run>/`, and `--keep`
  leaves the working copies too (their path is printed).
- Working copies are made in the system temp folder, not here. An agent started inside this
  repository would read this project's own `CLAUDE.md` and `AGENTS.md` from the parent folders,
  and the `bare` variant would not be bare.
- Each run gets its own copy of `node_modules/magik-design-system`, so a run that patches the
  package cannot affect the next one, and doctor's integrity check reports it.
- `--setting-sources project` in `config.json` keeps your personal Claude Code settings and memory
  out of the runs. Other agents: change `agent` in `config.json`; the task arrives on stdin.

## Testing the pipeline without an agent

```sh
node evals/run.mjs --agent "node evals/fake-agents/bad.mjs" --tasks settings-form --variants full --runs 1
node evals/run.mjs --agent "node evals/fake-agents/good.mjs" --tasks settings-form --variants full --runs 1
```

The first must fail with design-system errors, the second must pass. A third stand-in changes
nothing; with it every variant must pass, which shows the scoring judges the agent's work and not
the variant's missing files:

```sh
node evals/run.mjs --agent "node evals/fake-agents/noop.mjs" --tasks settings-form --runs 1
```
