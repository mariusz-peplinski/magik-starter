<!-- BEGIN:magik-design-system -->
<!-- Managed by `npx magik init`, which rewrites this block (CI: `npx magik init --check`). Your notes go outside the markers. -->
## Magik Design System 0.6.0

Your memory of Magik is wrong by default: it is not in your training data. Prefer retrieval-led reasoning over pre-training-led reasoning; the installed files named here are the truth.

Load once at the app root; `class="mg"` on `<html>`; themes `data-theme="light"`, `data-mg-temp="warm"`:
```tsx
import 'magik-design-system/dist/magik.css';
import 'magik-design-system';
import { Button } from 'magik-design-system/react';
```

### Protocol
1. Before building UI: `npx magik search "<intent>"`, then `npx magik show <Component>`; use only the props it documents.
2. Never write `mg-*` classes, raw colours, font stacks, shadows or radii: components and `--mg-*` tokens only (`npx magik token nearest <value>`).
3. Something missing: use the closest component and run `npx magik gap "<what>"`. Never build a one-off component that imitates the design system.
4. Before finishing: `npm run lint` and `npx magik doctor`. Fix every finding, never disable a rule. Then the rendered page: the last section of this block.

### Hard rules (full text: `npx magik rules --tier fixed`)
- MUST: colour only via `--mg-*` tokens (spacing too where a step exists); greys plus at most one accent moment per screen.
- MUST: accent `#ff0066` only means "look here" (focus, current, selection), never status or a fill; text on it `--mg-on-accent`.
- MUST: one primary action per view (inverse ink); danger is a red outline with `×` and a verb.
- MUST: status = glyph + word in `--mg-ok|warn|danger|info`, never colour alone; palette colours only for data and status.
- MUST: IBM Plex Sans speaks, Source Code Pro measures (IDs, numbers, code); type-scale tokens; tabular numerals in columns.
- MUST: depth = surface tone + 1px line; radius 2px marks, 3px controls, 4px panels; focus ring 2px accent, 2px offset.
- MUST: motion 140–240 ms, `--mg-ease`, only for a state change, off under `prefers-reduced-motion`.
- MUST: ASCII in Mono from glyphs the font has; decorative ASCII is `aria-hidden`; animated ASCII has a static first frame.
- MUST: contrast ≥ 4.5:1 in every theme, visible focus, keyboard; theme via `data-theme`, not `prefers-color-scheme` alone. Accessibility outranks all.
- MUST NOT: shadows, gradients, blur, glow, glassmorphism; pills, circles, radius above 4px; hex values or ad-hoc greys.
- MUST NOT: emoji or icon fonts; mono for prose, labels or buttons; the ornament face beyond one heading.
- MUST NOT: `transition: all`, bouncy or looping decoration; bento grids, icon-title-blurb cards, stat banners.

### Index
[Magik UI docs index]|root: ./node_modules/magik-design-system
|rules, glossary: llms.txt · everything: llms-full.txt · component docs: manifest/components/{Name}.md
|Foundations: Layer=A depth plane: 0 frame (window, sidebar), 1 panel… ; Ornament=Pixel-blackletter heading (40/60/80px) for one ma… ; Reading=Reading mode for a section: running text at 16/27… ; Text=Text in one step of the type scale (hero, display…
|Marks: Caret=Decorative `^` mark (accent): the brand mark and… ; Plate=Framed box with its label notched into the top ed… ; RegistrationMarks=Four + marks on the corners of the one important… ; SectionRule=Section heading drawn as a rule: ──┤ LABEL ├── me…
|ASCII: AsciiArt=Static ASCII art (`pre`), aria-hidden by default;… ; AsciiField=Living ASCII texture for a site hero or boot scre… ; AsciiFigure=Captioned ASCII figure; `plate` frames it with th… ; AsciiPiece=Your own animated ASCII piece: a pure frame(t), f… ; AsciiTrace=Decorative ASCII ridge (footer signature), drawn… ; BlockChart=Multi-row chart of values in eighth blocks, drawn… ; CharacterBar=One-line bar of squares ▪▫ for a share, planned w… ; EmptyState=Dashed plate for an empty view: quiet ASCII figur… ; Leader=Dotted fill between a key and its value in a flex… ; Legend=Key of a segmented CharacterBar: square swatch in… ; Sparkline=Inline trend of samples as eighth blocks ▁▂▃▅▇ (a… ; Spinner=Decorative (aria-hidden) ASCII activity mark: bra…
|Actions: Button=Action button: primary (inverse ink, one per view… ; InlineCode=Code, a path or a parameter inside running text,… ; Kbd=One keyboard key as a key cap (`Esc`); group a ch… ; Link=Text link in ink with an accent underline; `quiet…
|Forms: Checkbox=Native checkbox with a CSS-drawn square box and i… ; Chip=Framed item with a palette tag square, label and… ; Field=Label + control + hint or error, wired for screen… ; Fieldset=Groups Radio (or Checkbox) controls under a legen… ; Input=One-line text field (native input); wrap it in Fi… ; Radio=Native radio with a CSS-drawn diamond and its lab… ; Range=Native slider (input type="range") for a value pi… ; Search=Search field (native type="search") with an optio… ; Select=Native drop-down with the CSS chevron; wrap it in… ; Stepper=Number input with − and + buttons that js/magik.j… ; Swatches=Radio group of palette colour squares; the chosen… ; Switch=Native checkbox switch (role="switch") with a rec… ; Textarea=Multi-line text field (native textarea); wrap it…
|Status: Alert=Message row: glyph in a square, key word, message… ; Count=Small framed number next to a tab, nav or sidebar… ; Progress=4px progress line with a label and a Mono value;… ; Status=Status of a run or task: glyph + word in the stat… ; Tag=Category marker: a small palette square + word (n… ; ToastRegion=The bottom-right live region that `toast()` fills…
|Navigation: Breadcrumbs=Path to the current page: an ordered list of link… ; Menu=Button that opens a list of actions (role="menu")… ; Nav=Site navigation: wordmark, page links (current on… ; Pager=← / → icon buttons around a Mono range ("1–6 of 4… ; SegmentedControl=A few short options in a frame (radios), one chos… ; Sidebar=App sidebar (workspace switch, section links, use… ; Tabs=Tabs that switch panels of content (role="tablist… ; ThemeToggle=Light-theme switch (ghost button), handled by js/…
|Data: Callout=Labelled box inside an article ("In brief", "Disc… ; Card=Frame for one item of content (answer, record, fi… ; CodeBlock=Code block with caption and Copy button (js/magik… ; ContentTable=Reading table (changelog, plans, references): tex… ; Disclosure=Native details/summary that folds away a log or d… ; Figure=Captioned figure: a Frame (image, screenshot, tex… ; GlyphGrid=Specimen grid of a font's characters, one per cel… ; KeyValueList=Key–value facts (executor, time, progress) with d… ; Prose=Container for long text and rendered Markdown (pl… ; RunLog=Mono run log: time, kind and message per line in… ; Table=Data table (44px rows); `interactive` + `select`… ; Timeline=Ordered steps on one rule, each marked with a reg…
|Overlays: CommandPalette=Searchable list of commands in a modal (Ctrl K);… ; Dialog=Modal dialog (native `<dialog>`): title, descript… ; Drawer=Off-canvas modal panel (sidebar, filters) for nar… ; Tooltip=Inverse-ink hint on hover and focus for a control…
|Chat: Composer=Chat prompt box: growing textarea, options row an… ; Message=Chat message: a person's bubble (other, user), an…
|Patterns: Window=App shell: frame with sidebar, inset list panel (…
|react guide: docs/react.md

### Before you report
After `npm run lint` and `npx magik doctor` pass, run `npm run build` and then `npx magik audit dist` (your build folder; needs Playwright in the project). It opens the built app in a browser and checks what is rendered: colours, the type scale and its line heights, radii, shadows. Fix what it reports and run it again.
<!-- END:magik-design-system -->
