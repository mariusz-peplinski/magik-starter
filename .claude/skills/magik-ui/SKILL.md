---
name: magik-ui
description: Procedure for building or changing UI with the Magik Design System (magik-design-system) - a page, screen, form, dialog, table, component, its styling, layout, colours, fonts, spacing, icons or theme. Use it before writing or editing JSX/TSX markup or CSS in this project, and when the user asks for a new view or a visual change.
---
<!-- Managed by `magik init` (magik-design-system 0.6.1). The next `magik init` overwrites local edits; delete this line to keep your own version. -->

# Building or changing UI with Magik

The rules are in the Magik block of AGENTS.md (always loaded). This is the order of work.

1. **Find.** Name the intent in plain words and run `npx magik search "<intent>"` (MCP: `magik_plan`). Read the verdict: a component, classes only, or nothing.
2. **Read.** `npx magik show <Component>` (MCP: `docs-show`) for its props, when to use it and when not. Values: `npx magik tokens <query>`; a raw value you were given: `npx magik token nearest <value>`.
3. **Compose.** Import components from `magik-design-system/react`; every look is a prop. Layout (grid, gap, margin, width) goes on your own wrapper element, with `--mg-space-*` tokens. Do not restyle a Magik component from outside, and do not copy its markup.
4. **Verify.** Read the lint output the edit hook returns and fix it. Before you report: `npm run lint`, `npx magik doctor`, then `npm run build` and `npx magik audit dist` (the built app in a browser, no server needed; `npx magik audit <url>` for a running one). The audit sees what lint cannot: rendered colours, the type scale with its line heights, radii and shadows in all four themes. Fix what it reports and run it again. For a larger change, ask the `magik-reviewer` subagent to review the diff.
5. **Report gaps.** When nothing fits, use the closest component, run `npx magik gap "<what>" --component <Name> --context "<where; what you did instead>"`, and name the gap in your final message. A gap is a request to the design system, not a licence for a look-alike component.
