---
title: Orkestra — Design system
owner: TBD
sources:
  - frontend/src/styles.css
  - frontend/src/index.html
  - frontend/src/app/components/topbar/topbar.css
  - frontend/src/app/components/prompt-bar/prompt-bar.css
  - frontend/src/app/components/run-column/run-column.css
  - frontend/src/app/components/stage-section/stage-section.css
  - frontend/src/app/components/pipeline-stage/pipeline-stage.css
  - frontend/src/app/components/history-panel/history-panel.css
  - frontend/src/app/components/stage-output/stage-output.css
  - frontend/src/app/components/error-banner/error-banner.css
  - frontend/src/app/components/observatory-filters/observatory-filters.css
  - frontend/src/app/components/observatory-stage/observatory-stage.css
  - frontend/src/app/components/observatory-race/observatory-race.css
  - frontend/src/app/components/observatory-sparkline/observatory-sparkline.css
  - frontend/src/app/components/observatory-tooltip/observatory-tooltip.css
  - frontend/src/app/components/observatory-data/observatory-data.css
  - frontend/src/app/components/observatory-log/observatory-log.css
  - frontend/src/app/pages/workbench-page/workbench-page.css
  - frontend/src/app/pages/observatory-page/observatory-page.css
verified: 03ee780
status: current
---

# Orkestra — Design system (sync)

Source of truth, read-only: `frontend/src/styles.css` (all global custom properties are declared in its `:root`).
`frontend/src/app/app.css` declares **no** custom properties; it only consumes them. The only component-scoped custom
properties are listed below. Values are copied verbatim from the sources (including casing). Nothing here
is invented; each value cites its file. Contrast ratios are the ones written in the comments of `frontend/src/styles.css`
or recorded in `odd/tasks/observatorio.md` (L8); no test checks them. The sheet [system.html](system.html) shows the same values.

**The app is dark only** ([ADR 0012](../docs/adr/0012-dark-only.md)): `:root` declares `color-scheme: dark`, the `--*-dark`
primitives and, for each, an unsuffixed alias (`--bg-canvas: var(--bg-canvas-dark)`); there are no light tokens, no
`light-dark()` and no theme toggle. `frontend/src/index.html` has `<meta name="color-scheme" content="dark">` and
`<meta name="theme-color" content="#0D0D11">`. Fonts are self-hosted and the sheet has no external URL.

The palette is the user's: base `#0D0D11`, panels `#16171D`, 1px borders `#252525`, text `#E5E7EB` / `#9CA3AF`
(`odd/tasks/observatorio.md` S2), with amber as the accent plus a muted semantic set ([ADR 0010](../docs/adr/0010-muted-semantic-color-palette.md)).
`--bg-chrome-dark` equals the canvas and `--border-strong-dark` equals `--border-subtle-dark`; elevated
(`#1e1f26`) and code (`#08080b`) are derived from base and panel by small lightness steps, with no new hue
(comment in `frontend/src/styles.css`). `#252525` is a divider only; controls use `--control-border`.

## Colors — dark primitives

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--bg-canvas-dark` | `#0d0d11` | Page background | `frontend/src/styles.css` |
| `--bg-chrome-dark` | `#0d0d11` | Top bar | `frontend/src/styles.css` |
| `--bg-surface-dark` | `#16171d` | Panels, inputs | `frontend/src/styles.css` |
| `--bg-elevated-dark` | `#1e1f26` | Hover, raised surfaces | `frontend/src/styles.css` |
| `--bg-code-dark` | `#08080b` | Code output background | `frontend/src/styles.css` |
| `--border-subtle-dark` | `#252525` | Hairlines, dividers (not a control border) | `frontend/src/styles.css` |
| `--border-strong-dark` | `#252525` | Top bar bottom border, connectors | `frontend/src/styles.css` |
| `--control-border-dark` | `#6b7280` | Border of selects, textarea and buttons, baselines of the races (3:1) (3.70:1 on panel, 4.01:1 on base) | `frontend/src/styles.css` |
| `--text-primary-dark` | `#e5e7eb` | Body and headings | `frontend/src/styles.css` |
| `--text-secondary-dark` | `#9ca3af` | Secondary text, metadata | `frontend/src/styles.css` |
| `--text-muted-dark` | `#8b929e` | Muted text (5.71:1 on panel, 5.24:1 on elevated) | `frontend/src/styles.css` |
| `--accent-dark` | `#e5a93c` | Amber: what is active (current link, selected tab or mark, running stage, "ahora"), the Ejecutar border, focus ring | `frontend/src/styles.css` |
| `--accent-hover-dark` | `#f0b954` | Accent hover (declared; no component reads it) | `frontend/src/styles.css` |
| `--accent-tint-dark` | `rgba(229, 169, 60, 0.12)` | Selected row / selection background | `frontend/src/styles.css` |
| `--accent-ink-dark` | `#0d0d11` | Text on accent fill | `frontend/src/styles.css` |
| `--status-run-dark` | `#e5a93c` | RUNNING (amber) | `frontend/src/styles.css` |
| `--status-ok-dark` | `#78be87` | COMPLETED (muted green) | `frontend/src/styles.css` |
| `--status-err-dark` | `#e5776e` | FAILED; cancel action (muted red) | `frontend/src/styles.css` |
| `--status-cancel-dark` | `#9ca3af` | CANCELLED (neutral, with hollow square) | `frontend/src/styles.css` |
| `--model-1-dark` | `#6ea8e6` | Model identity 1 (blue, circle) | `frontend/src/styles.css` |
| `--model-2-dark` | `#a98bdb` | Model identity 2 (violet, square) | `frontend/src/styles.css` |
| `--model-3-dark` | `#55bfc2` | Model identity 3 (teal, triangle) | `frontend/src/styles.css` |
| `--ramp-1-dark` | `#a6d6af` | History stacked bar, completed, light green (position 0) | `frontend/src/styles.css` |
| `--ramp-2-dark` | `#78be87` | History stacked bar, completed, medium green (positions 1 and 3) | `frontend/src/styles.css` |
| `--ramp-3-dark` | `#4e9560` | History stacked bar, completed, dark green (position 2) | `frontend/src/styles.css` |
| `--scroll-track-dark` | `#0d0d11` | Scrollbar track | `frontend/src/styles.css` |
| `--scroll-thumb-dark` | `#3a3b42` | Scrollbar thumb | `frontend/src/styles.css` |

## Colors — semantic aliases (what components consume)

Every alias resolves to its dark primitive: `--<name>: var(--<name>-dark)` (`:root` of `frontend/src/styles.css`). Components use only these.

| Token | Value | Source |
| --- | --- | --- |
| `--bg-canvas` | `var(--bg-canvas-dark)` | `frontend/src/styles.css` |
| `--bg-chrome` | `var(--bg-chrome-dark)` | `frontend/src/styles.css` |
| `--bg-surface` | `var(--bg-surface-dark)` | `frontend/src/styles.css` |
| `--bg-elevated` | `var(--bg-elevated-dark)` | `frontend/src/styles.css` |
| `--bg-code` | `var(--bg-code-dark)` | `frontend/src/styles.css` |
| `--border-subtle` | `var(--border-subtle-dark)` | `frontend/src/styles.css` |
| `--border-strong` | `var(--border-strong-dark)` | `frontend/src/styles.css` |
| `--control-border` | `var(--control-border-dark)` | `frontend/src/styles.css` |
| `--text-primary` | `var(--text-primary-dark)` | `frontend/src/styles.css` |
| `--text-secondary` | `var(--text-secondary-dark)` | `frontend/src/styles.css` |
| `--text-muted` | `var(--text-muted-dark)` | `frontend/src/styles.css` |
| `--accent` | `var(--accent-dark)` | `frontend/src/styles.css` |
| `--accent-hover` | `var(--accent-hover-dark)` | `frontend/src/styles.css` |
| `--accent-tint` | `var(--accent-tint-dark)` | `frontend/src/styles.css` |
| `--accent-ink` | `var(--accent-ink-dark)` | `frontend/src/styles.css` |
| `--status-run` | `var(--status-run-dark)` | `frontend/src/styles.css` |
| `--status-ok` | `var(--status-ok-dark)` | `frontend/src/styles.css` |
| `--status-err` | `var(--status-err-dark)` | `frontend/src/styles.css` |
| `--status-cancel` | `var(--status-cancel-dark)` | `frontend/src/styles.css` |
| `--model-1` | `var(--model-1-dark)` | `frontend/src/styles.css` |
| `--model-2` | `var(--model-2-dark)` | `frontend/src/styles.css` |
| `--model-3` | `var(--model-3-dark)` | `frontend/src/styles.css` |
| `--ramp-1` | `var(--ramp-1-dark)` | `frontend/src/styles.css` |
| `--ramp-2` | `var(--ramp-2-dark)` | `frontend/src/styles.css` |
| `--ramp-3` | `var(--ramp-3-dark)` | `frontend/src/styles.css` |
| `--scroll-track` | `var(--scroll-track-dark)` | `frontend/src/styles.css` |
| `--scroll-thumb` | `var(--scroll-thumb-dark)` | `frontend/src/styles.css` |
| `--shadow-elevated` | `var(--shadow-elevated-dark)` | `frontend/src/styles.css` |

Which aliases components actually read (found by search under `frontend/src/app/`): `--bg-chrome` only in `topbar.css`; `--bg-code` only in `stage-output.css`; `--text-muted` only in `pipeline-stage.css` (and `.status-dot` in `frontend/src/styles.css`); `--accent-tint` in `history-panel.css` and `pipeline-stage.css`; `--accent-ink` only in `.skip-link` of `frontend/src/styles.css`; `--accent-hover` and `--shadow-elevated` are declared and read by no stylesheet.

## Color roles (S8)

Color carries meaning, never decoration (`odd/tasks/observatorio.md` S8). Observed in the component CSS:

| Role | Token | Where | Source |
| --- | --- | --- | --- |
| Active | `--accent` | current nav link underline (`a.active`), selected Pipeline/Agente tab and selected example (underline), Ejecutar border, tag "mejor", keyboard-focus ring of a point, `:focus-visible` outline | `topbar.css`, `prompt-bar.css`, `observatory-race.css`, `frontend/src/styles.css` |
| Running | `--status-run` (amber) | the running stage (name, time, word, output edge, caret, live head), the run line while running | `stage-section.css`, `run-column.css` |
| Completed | `--status-ok` | stage tone and ✓ of a completed stage, the ✓ of the run line, waterfall bar of the run detail page | `stage-section.css`, `run-column.css`, `pipeline-stage.css`, `status-mark.ts` |
| Error | `--status-err` | failed stage (✕ at the bar end, word, output edge, message), ✕ of a failed point and of a failed trend step, completion rate under 80 % (with ✕) | `stage-section.css`, `observatory-race.css`, `observatory-sparkline.css`, `status-mark.ts` |
| Cancelled | `--status-cancel` (stages, waterfall, history) / `--text-secondary` (hollow □ of a point) | neutral tone; hollow □ plus the word | `stage-section.css`, `pipeline-stage.css`, `history-panel.css`, `observatory-race.css` |
| Model identity | `--model-1..3` | name, glyph, bar, points and trend line of a race, the winner in the sentence, tooltip name; shape circle, square, triangle by `index % 3` | `observatory-race.css`, `observatory-stage.css`, `observatory-sparkline.css`, `observatory-tooltip.css`, `model-glyph.ts` |
| Completed share of a run | `--ramp-1..3` | history stacked bar by stage position (light, medium, dark green) | `history-panel.css` |

Status is never color alone: symbol or shape plus the word (`status-mark.ts`, `.st-word` in `stage-section.css`, `.st` in `history-panel.css`).

## Typography

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--font-sans` | `'IBM Plex Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` | UI text | `frontend/src/styles.css` |
| `--font-mono` | `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` | Numbers, durations, ids, code (never labels) | `frontend/src/styles.css` |

- Base: `font-size: 16px; line-height: 1.5` on `html, body` (`frontend/src/styles.css`).
- Fonts are self-hosted: `frontend/angular.json` (`styles`) bundles `@fontsource/ibm-plex-sans`
  400/500/600/700 and `@fontsource/jetbrains-mono` 400/500 (`frontend/package.json`).
  `frontend/src/index.html` loads no remote fonts. Design artboards may not reference external assets, so they
  render with the system fallbacks of the same stacks.
- Sizes in use (`frontend/src/app/**/*.css`):
  - Column: the prompt textarea `1.25rem` / 1.55 (`1.125rem` under 760px; `prompt-bar.css`); the Observatorio answer sentence `1.5rem` / 500 (`1.25rem` under 760px; `observatory-stage.css`); the filter sentence `1.375rem` (`1.1875rem` under 760px; `observatory-filters.css`); stage name `1rem` / 600 (`stage-section.css`); run line `0.9375rem` (`run-column.css`); stage name in the Observatorio `0.9375rem` / 600; model name in a race `0.875rem` / 600 (`observatory-race.css`).
  - Controls and meta: `0.875rem` controls line and examples (`prompt-bar.css`); `0.8125rem` tables, tooltip and stage word; `0.75rem` table heads, race sub-line and trend change; `0.6875rem` axis ticks.
  - Other pages: `0.9375rem` the brand name (`topbar.css`); `1rem` the `/historial` and run detail `h1` (`history-page.css`, `run-detail-page.css`).
  - Weights `400`, `500`, `600`, `700`. Numeric data uses `.tabular` → `font-variant-numeric: tabular-nums` (`frontend/src/styles.css`) or `.num` with `--font-mono` and `tabular-nums` in each Observatorio component.

## Spacing and layout

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--space-1` | `0.25rem` | 4px | `frontend/src/styles.css` |
| `--space-2` | `0.5rem` | 8px | `frontend/src/styles.css` |
| `--space-3` | `0.75rem` | 12px | `frontend/src/styles.css` |
| `--space-4` | `1rem` | 16px | `frontend/src/styles.css` |
| `--space-5` | `1.5rem` | 24px | `frontend/src/styles.css` |
| `--space-6` | `2rem` | 32px | `frontend/src/styles.css` |
| `--column-width` | `928px` | Width of the reading column (`.reading-column`) | `frontend/src/styles.css` |

The column components use fixed pixel paddings and gaps (`14px`, `12px`, `8px`, `6px`) instead of these tokens (`prompt-bar.css`, `observatory-*.css`).

## Radius

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--radius-sm` | `6px` | Error banner, history state, run detail state, `.ghost-btn`, skip link, saved-notice close | `frontend/src/styles.css` |
| `--radius-md` | `10px` | Declared in `:root`; no component reads it | `frontend/src/styles.css` |
| `--radius-lg` | `14px` | Declared in `:root`; no component reads it | `frontend/src/styles.css` |

The column components use literal radii: `4px` the prompt textarea (`prompt-bar.css`); `3px` the Ejecutar/Cancelar button, "Reintentar", the Observatorio `.btn`, the tooltip and a point's focus ring (`prompt-bar.css`, `run-column.css`, `observatory-page.css`, `observatory-tooltip.css`, `observatory-race.css`).

## Shadows

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--shadow-elevated-dark` | `0 12px 32px rgba(0, 0, 0, 0.38)` | Declared; not used by any component stylesheet | `frontend/src/styles.css` |

The only `box-shadow` declarations under `frontend/src/app/` are `inset 2px 0 0` selection edges (`history-panel.css`, `pipeline-stage.css`, `stage-output.css`).

## Component-scoped custom properties

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--stage-cols` | `200px minmax(0, 1fr) 68px 104px` | Column grid shared by the time axis and each stage row: name, bar, duration, state | `frontend/src/app/components/run-column/run-column.css` |
| `--tone` | `var(--text-secondary)`; `--status-run`, `--status-ok`, `--status-err`, `--status-cancel` by `data-tone` | Color of a stage's glyph and bar | `frontend/src/app/components/stage-section/stage-section.css` |
| `--hue` | `var(--model-1)`, `var(--model-2)`, `var(--model-3)` by `data-m` | Color of a race | `frontend/src/app/components/observatory-race/observatory-race.css` |
| `--quiet-select-size` | `1.375rem` (`1.1875rem` under 760px) in the filter sentence; `0.875rem` default | Font size of a `.quiet-select` | `frontend/src/app/components/observatory-filters/observatory-filters.css`, `frontend/src/styles.css` |
| `--wf-name` | `13rem` | Waterfall (run detail): stage-name column | `frontend/src/app/components/pipeline-stage/pipeline-stage.css` |
| `--wf-value` | `10.5rem` | Waterfall: value column (fits "En curso 123.45 s") | `frontend/src/app/components/pipeline-stage/pipeline-stage.css` |
| `--wf-gap` | `var(--space-4)` | Waterfall: column gap | `frontend/src/app/components/pipeline-stage/pipeline-stage.css` |

No other component stylesheet under `frontend/src/app/` declares custom properties.

## Shared primitives (`frontend/src/styles.css`)

- `.reading-column` — the shared single column: `display: block`, `width: min(var(--column-width), 100%)`, `margin: 0 auto`, `padding: 0 var(--space-5) 96px` (`0 var(--space-4) 96px` under 760px), no outline on focus. The Observatorio page uses it (`<main class="reading-column">`); the Workbench `.column` (`workbench-page.css`) repeats the same values with `928px` written out instead of using the class.
- `.quiet-select` — a select without box: `appearance: none`, transparent, `1px solid --control-border` bottom line, `min-block-size: 28px` (`44px` under 760px), decorative chevron drawn by `::after`, font size `--quiet-select-size` (default `0.875rem`); hover turns the line `--text-primary`. Used by the Observatorio filter sentence; the Workbench controls line has its own `.selw` with the same rules (`prompt-bar.css`).
- `.sr-only` — clipped to 1px (`clip-path: inset(50%)`, absolute, `!important`) and **stays clipped when focused** (`:focus` / `:focus-visible` remove the outline only). Used by the `h1` of the Workbench and of the Observatorio and by the hidden labels of the filters.
- `.visually-hidden` — the same clipping, but only while the element is not `:focus-within` or `:active`, so it is revealed on focus. Used by the skip link and by hidden labels and texts in other components.
- `.skip-link` — fixed, accent fill, `--accent-ink` text, `--radius-sm`, `z-index: 1000`.
- `.section-label` — the **single** section-label style: `--font-sans`, `0.8125rem`, weight `600`, `letter-spacing: 0`, `text-transform: none`, `--text-secondary`. Used by `history-panel.css`, `pipeline-stage.html`, `output-panel.html`, `run-detail-page.html`.
- `.ghost-btn` — transparent, `1px solid --control-border`, `--radius-sm`, padding `0 0.625rem`, `0.8125rem` / `500`, `--text-primary`; hover `--bg-elevated`; disabled opacity `0.55`; inline SVG `15px`; transition `150ms ease`. Used by the History, run detail, output and error-banner templates.
- `.status-dot` — `7px` circle, `--text-muted` by default, `--status-*` by `data-status`; `.status-pill` — `0.76rem` / `600`, radius `999px`, `1px solid --border-subtle`, border and text take `--status-*` (used by `stage-output.html`, `run-detail-page.html`).
- `.tabular`.
- Declared and not used by any template or component stylesheet (found by search at `03ee780`): `.icon-btn` (shares the `.ghost-btn` rule), `.control-select`, `.compact-label`.

## Navigation bar (`frontend/src/app/components/topbar/topbar.css`, `topbar.html`)

The top bar is navigation only and identical on every page ([ADR 0008](../docs/adr/0008-pages-with-one-job-and-a-navigation-only-top-bar.md)). It has no theme toggle ([ADR 0012](../docs/adr/0012-dark-only.md)).

- One row, `min-height: 40px`, `--bg-chrome`, bottom `1px solid --border-strong`, horizontal padding `--space-3`.
- Brand: 20px mark (three 4px squares in `--accent`, `--status-ok`, `--text-primary` on a `--border-strong` line) and the name at `0.9375rem` / `700`.
- Links (Workbench, Historial, Observatorio) inside `<nav aria-label="Principal">`: `0.8125rem` / `500`, `--text-secondary`, padding `0 0.625rem`, min height `39px`; hover `--text-primary` on `--bg-elevated`; the current one (`aria-current="page"`, class `active`) is `--text-primary` with a `2px` bottom border in `--accent`.
- Under `759px` the bar is `45px` high and links get min height `44px`; under `479px` the brand name is visually hidden and the mark stays.

## Workbench column ([ADR 0011](../docs/adr/0011-reading-column-interface.md))

Page (`workbench-page.css`): one `.column`, `width: min(928px, 100%)`, centered, no side column, no cards, no shadows. The `h1` is `.sr-only`.

| Component | Rules found | Source |
| --- | --- | --- |
| Prompt | Textarea on `--bg-surface`, `1px solid --control-border`, `4px` radius, padding `18px 20px`, min height `128px`, `1.25rem` / 1.55; placeholder and disabled text `--text-secondary` | `prompt-bar.css` |
| Controls line | One wrapping flex row, gap `6px 14px`, `0.875rem`, `--text-secondary`; "·" separators in `--control-border`; Pipeline \| Agente as tabs (`aria-pressed="true"` → `--text-primary` with a `2px` underline in `--accent`); two underlined selects (`.selw`); the run button at the right (`margin-left: auto`, min width `128px`, min height `40px`, `1px solid --control-border`, `3px` radius, `0.9375rem` / `600`; the Ejecutar variant has an `--accent` border; "· Ctrl+Enter" at weight `400`). Under 760px the button is full width and the separators hide | `prompt-bar.css` |
| Examples | A row of text buttons in `--text-secondary`; the loaded one has an `--accent` underline | `prompt-bar.css` |
| Run line | `0.9375rem`; the glyph and title take the phase color (running amber, completed ✓ green, failed ✕ red, cancelled and incomplete neutral); elapsed time in mono; "Guardada · Ver en historial" notice; "Reintentar" after an error (`3px` radius, `--control-border`) | `run-column.css` |
| Time axis | Drawn once above the rows, `0.65625rem` mono ticks in `--text-secondary`, in the bar column of `--stage-cols`; hidden under 760px | `run-column.css` |
| Stage section | Row of `min-height: 44px` on `--stage-cols`: toggle (chevron, glyph, name `1rem` / `600`), bar, time (mono `0.875rem`), word (`0.8125rem`); track `2px --border-subtle`, bar `6px` high in `--tone`, predicted bar outlined `1.5px --control-border`, live head `3px` wide in `--status-run`; output with a `2px` left edge (`--border-subtle`, amber while running, red on error), mono `0.84375rem` / 1.7 (sans for prose), folded to two lines in `--text-secondary`; pending and skipped names in `--text-secondary` at weight `400`; blinking caret `8px` × `15px` only without reduced motion | `stage-section.css` |
| Error banner | `--bg-surface`, `1px solid --border-subtle`, `2px --status-err` left edge, `--radius-sm`, `0.8125rem` | `error-banner.css` |

## Observatorio column ([ADR 0011](../docs/adr/0011-reading-column-interface.md))

Page (`observatory-page.css`, `observatory-page.html`): `<main class="reading-column">`; loading skeleton in `--border-subtle`; states ("Todavía no hay ejecuciones", error with "Reintentar", empty period with a way to widen it) with a `1.25rem` / `600` title and a quiet `.btn` (`1px solid --control-border`, `3px` radius, min height `36px`, `44px` under 760px).

| Component | Rules found | Source |
| --- | --- | --- |
| Filters | The sentence `1.375rem`, `--text-secondary`, with two `.quiet-select` in `--text-primary` separated by "·"; stacked under 760px | `observatory-filters.css` |
| Stage head | Number `0.8125rem` + name `0.9375rem` / `600` in a `164px` column; the answer `1.5rem` / 500: "Mejor: " then the model in its hue with its glyph, then median and `n=` ; the gray clause `0.875rem` / 400 in `--text-secondary`; no winner → the text in `--text-secondary` at weight `400` | `observatory-stage.css` |
| Axis row | Grid `150px minmax(0, 1fr) 150px 84px`, gap `14px`; ticks `0.6875rem` mono in `--text-secondary`, unit on the last tick; column heads "Evolución" and "Completadas" | `observatory-stage.css` |
| Race | Same grid, `min-height: 50px`: name (`0.875rem` / 600, glyph and name in `--hue`) with a `0.75rem` sub-line (n, "mejor" in `--accent`); track with `1px --border-subtle` grid lines, baseline `1px --control-border`, bar `8px` high from 0 to the median in `--hue` (outlined `1.5px`, without fill, when the model is under 80 %), median tick `2px` × `15px` in `--text-primary`, median value label; "n<3" label in `--text-secondary` when there is no bar | `observatory-race.css` |
| Point | Button `24px` (`30px` under 760px) with a `14px` SVG: circle, square or triangle in `--hue`; hollow (`--bg-canvas` fill, `1.6` stroke) when n < 3; failed = ✕ `2.2` stroke `--status-err`; cancelled = hollow square `--bg-canvas` fill, `--text-secondary` stroke; hover ring `1px --text-secondary`, pinned (`aria-pressed`) `1.5px --text-primary`, focus `2px --accent` | `observatory-race.css` |
| Trend | SVG line `1.6` stroke in `--hue` (dashed `3 3` when n < 3), points in the model shape, ✕ in `--status-err` for failures, baseline `--border-subtle`; next to it the change in `0.75rem` `--text-secondary` mono, "—" with the minimum in its `title` when there are fewer than 4 completed steps | `observatory-sparkline.css`, `observatory-race.css` |
| Completion | Right-aligned `0.9375rem` mono; under 80 %: `--status-err` with "✕ " | `observatory-race.css` |
| Tooltip | Fixed, `--bg-surface`, `1px solid --control-border`, `3px` radius, padding `8px 10px`, `0.8125rem`, max width `min(300px, calc(100vw - 16px))`; model in its hue, stage, duration `0.9375rem` / `600`, status mark, run link and date | `observatory-tooltip.css` |
| Model glyph | 12px viewBox SVG sized per use (`14px` in races, `16px` in the sentence): circle (`--model-1`), square (`--model-2`), triangle (`--model-3`); decorative (`aria-hidden`) | `model-glyph.ts` |
| Ver datos | A `<details>` with a `44px` summary (`0.9375rem`, chevron, no box); one table per stage (caption `0.8125rem` / `600`, head `0.75rem` `--text-secondary`, rows `28px`, `44px` under 760px, `1px --border-subtle` between rows; numbers mono right-aligned); the "Bitácora" below with its count | `observatory-data.css`, `observatory-log.css` |
| Status mark | Symbol plus word: ✓ `--status-ok`, ✕ `--status-err`, □ `--text-secondary` | `status-mark.ts` |

## Component rules (observed)

- Focus: `:where(a, button, input, select, textarea, pre[tabindex]):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }` (`frontend/src/styles.css`).
- Targets: `button` min 36×36px; `button, select` 44×44px under `(pointer: coarse)` (`frontend/src/styles.css`).
- Motion: `prefers-reduced-motion: reduce` neutralises animations/transitions globally (`frontend/src/styles.css`).
- Selection uses `--accent-tint`; caret uses `--accent` (`frontend/src/styles.css`).
- Surfaces: hairlines, no cards. History table (`history-panel.css`): rows `44px` with `--border-subtle` separators, numeric cells right-aligned in mono tabular.
- Waterfall of the run detail page (`pipeline-stage.css`): measured bar `16px` high filled with `--status-ok` / `--status-err` / `--status-cancel` by status; median as a dashed `1px --text-secondary` ghost bar; the running bar is a `135deg` hatch of `--accent` and `--bg-canvas`; the "ahora" line is `2px --accent`.
- History stacked bar (`history-panel.css`): completed segments use the green ramp by position; failed `--status-err`; cancelled `--status-cancel`.
- Empty/error state of the history: `.history-state` — dashed `--border-strong` box, `--radius-sm`; error variant has a `2px --status-err` left edge (`history-panel.css`).
- Status vocabulary (`frontend/src/app/core/utils/formatters.ts` `statusLabel`): Pendiente, En curso, Completado, Error, Cancelado.
- Durations (`formatters.ts` `formatSeconds`): `< 1000` → `"862 ms"`, else seconds with 1 decimal → `"56.1 s"`, `null` → `"—"`.

## Findings recorded during sync

- Changed since the previous sync (`e7a13ae`): the light theme is gone (28 light tokens, the `light-dark()` aliases, the toggle); `color-scheme` is `dark`; `--column-width`, `.reading-column`, `.quiet-select` and `.sr-only` were added to `frontend/src/styles.css`; the Workbench is a column (`prompt-bar`, `run-column`, `stage-section` replace `composer`, `workbench-header` and the Workbench use of `pipeline-stage`); the Observatorio is a column (`observatory-stage`, `observatory-race`, `observatory-sparkline`, `observatory-data` replace the panels, the band chart and the readout).
- The Workbench `.column` duplicates `.reading-column` (same values, `928px` literal) and `.selw` in `prompt-bar.css` duplicates `.quiet-select`; recorded as found.
- Declared and read by no component stylesheet: `--shadow-elevated`, `--radius-md`, `--radius-lg`, `--accent-hover`; classes `.icon-btn`, `.control-select`, `.compact-label` (found by search at `03ee780`).
- No contrast ratio is recorded for the column components; they read the same tokens (see [NFR](../docs/architecture/nfr.md#accessibility)).
- The previous `odd/tasks/redesign-instrument-console.md` findings (T3/T5) about `.danger-btn` no longer apply: `.danger-btn` and `.primary-btn` do not exist in the code.
