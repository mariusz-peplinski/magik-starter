# magik-starter

An empty React project set up so that an AI coding agent builds with the
[Magik Design System](https://github.com/mariusz-peplinski/magik-design-system) instead of around
it. Its one screen proves the wiring. The point is everything else: the instructions an agent
reads, the tools it can ask, and the checks that run on what it writes.

What each of these parts changes in what an agent builds was tested in an experiment with this
project as the subject: [the article](https://cyrkumfleks.pl/en/articles/coding-agents-design-system/) ([po polsku](https://cyrkumfleks.pl/artykuly/agenci-ai-design-system/)),
[the full report](https://cyrkumfleks.pl/en/reports/coding-agent-design-system/), [the session records](https://github.com/mariusz-peplinski/magik-agent-evals).

Copy it, delete `src/App.tsx`, and start asking an agent for screens. This version pins Magik 0.6.1.

```sh
npm install
npm run dev          # http://localhost:5173
npm run check        # lint, agent instructions are current, magik doctor
npm run build && npx playwright test    # the rendered app, four themes, axe
```

## What is here

| File | What it does | Who reads it |
|---|---|---|
| `AGENTS.md` | A block managed by `npx magik init`: a four-step protocol, the hard rules, a line per component. Your own notes go outside the markers. | Every agent, always. |
| `CLAUDE.md` | One line, `@AGENTS.md`. Claude Code reads `AGENTS.md` on its own only when no `CLAUDE.md` exists. | Claude Code. |
| `.mcp.json` | The `magik` MCP server, started from `node_modules`. Nine tools: find a component for an intent, show its docs, find a token, validate a snippet, report a gap. | Claude Code, and any client you copy it to (`npx magik init --print-mcp`). |
| `oxlint.config.mts`, `stylelint.config.mjs` | Extend the presets that ship in the package. Eight rules for TSX, five for CSS. | The editor, `npm run lint`, CI. |
| `.magik-disables.json` | The only place a disable comment for a Magik rule can be approved, with a reason. Empty. An approval added in the working tree is reported by `magik doctor` until a person commits it. | `magik doctor`, CI. |
| `.claude/settings.json` | Two hooks and deny rules. After each edit the changed file is checked (under a second) and the design-system findings go back to the agent. Before the agent stops, if it edited files, the whole project is checked once. The agent may not edit the lint configs, the workflow or `.claude/`. | Claude Code. |
| `.claude/hooks/*.mjs` | The two hook scripts. They call `magik doctor`. | Claude Code. |
| `.claude/skills/magik-ui/`, `.agents/skills/magik-ui/` | A skill with the working order for a new screen. | Claude Code; other agents that read `.agents/skills/`. |
| `.claude/agents/magik-reviewer.md` | A read-only subagent that answers five yes/no questions about a finished screen. | Claude Code. |
| `.github/workflows/magik.yml` | Lint, typecheck, build, `magik init --check`, `magik doctor --ci`, `magik audit` on the built app. | GitHub Actions. |
| `.github/CODEOWNERS` | Puts the files above behind a human review. Replace the placeholder owner. | GitHub. |
| `tests/magik.spec.ts` | Opens each route in four themes and fails on any rendered value Magik does not have; runs axe in dark and light. | `npx playwright test`, CI. |
| `tests/smoke.spec.ts` | The package works here: styles, behaviours, one copy of React, keyboard. | The same. |
| `evals/` | Measures whether any of this changes what an agent produces. See [evals/README.md](evals/README.md). | You. |

One command writes all of it except `tests/`, `evals/` and `.magik-disables.json`, and keeps the
managed parts current after an update of the package. Files it created once and you now own (the
lint configs, the workflow, `CODEOWNERS`) it leaves alone:

```sh
npx magik init --all --write-scripts
```

## How the layers fit

1. **Instructions** (`AGENTS.md`) tell the agent the rules and where to look. They are advice.
2. **Lookups** (`npx magik search`, `show`, `token nearest`, or the MCP tools) answer what the agent
   would otherwise guess: which component, which props, which token.
3. **The edit hook** tells the agent what it just got wrong, with the fix in the message, while the
   file is still open.
4. **CI** is the gate. It installs from the lockfile and lints with the rules that ship in the
   package, so a config the agent loosened changes nothing. Make the `magik` job a required check.
5. **The audit** looks at the running app, which is the only place a colour that arrives through a
   variable, or a class built at run time, can be seen.
6. **A reviewer**, the subagent or a person, judges what no check can: hierarchy, density, whether
   the screen is any good.

Hooks are feedback, not a barrier. An agent can write a file through a shell command and no hook
sees it. That is why the same checks run again in CI, and why the guard files need an owner.

## When the design system lacks something

The agent is told to use the closest component and run `npx magik gap "<what was missing>"`. The
gap is appended to `MAGIK-GAPS.md` with the query and the nearest matches. Send that file upstream:
it is the most useful feedback a design system gets.

## Updating Magik

```sh
npm i git+https://github.com/mariusz-peplinski/magik-design-system.git#v<new>
npx magik init --all      # rewrites the managed block and the managed files
npm run check
```

`init` leaves the files you own alone, so a change in their templates does not reach them: after an
update, compare `.github/workflows/magik.yml` with what `npx magik init --ci` writes in an empty
folder.

CI fails with `magik init --check` when the block in `AGENTS.md` is older than the installed
package, so the instructions cannot fall behind the components.

## Other agents

`AGENTS.md`, the scripts, the MCP server and CI work with any agent. The hooks, the skill and the
reviewer are Claude Code features. For Codex, Cursor or VS Code, `npx magik init --print-mcp`
prints the server config in each one's format.

## What this does not do

It does not make a screen good. Every check here can pass on a layout that is confusing or ugly.
It makes one kind of failure rare, a screen that quietly stops being Magik, and it says plainly
when the design system has no answer.
