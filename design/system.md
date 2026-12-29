---
title: Orkestra — Design system
owner: TBD
sources:
  - frontend/src/styles.css
  - frontend/src/app/components/topbar/topbar.css
  - frontend/src/app/components/composer/composer.css
  - frontend/src/app/components/pipeline-stage/pipeline-stage.css
  - frontend/src/app/components/history-panel/history-panel.css
  - frontend/src/app/components/observatory-*/**
  - frontend/src/app/pages/observatory-page/observatory-page.css
verified: e7a13ae
status: current
---

# Orkestra — Design system (sync)

Source of truth, read-only: `frontend/src/styles.css` (all global custom properties are declared in its `:root`).
`frontend/src/app/app.css` declares **no** custom properties; it only consumes them. The only component-scoped custom
properties are the waterfall ones (below). Values are copied verbatim from the sources (including casing). Nothing here
is invented; each value cites its file. Contrast ratios are the ones written in the comments of `frontend/src/styles.css`
or recorded in `odd/tasks/observatorio.md` (L8); no test checks them.

Theme model (from `frontend/src/styles.css`): dark is the default (`color-scheme: dark`); each semantic token
resolves with `light-dark(<light>, <dark>)` when supported, and to the light primitives when
`<meta name="color-scheme" content="light">` is the first meta in head. Fonts are self-hosted and the sheet has no
external URL.

The dark palette is the user's: base `#0D0D11`, panels `#16171D`, 1px borders `#252525`, text `#E5E7EB` / `#9CA3AF`
(`odd/tasks/observatorio.md` S2), with amber as the accent plus a muted semantic set ([ADR 0010](../docs/adr/0010-muted-semantic-color-palette.md)).
In dark, `--bg-chrome-dark` equals the canvas and `--border-strong-dark` equals `--border-subtle-dark`; elevated
(`#1e1f26`) and code (`#08080b`) are derived from base and panel by small lightness steps, with no new hue
(comment in `frontend/src/styles.css`). `#252525` is a divider only; controls use `--control-border`.

## Colors — dark primitives

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--bg-canvas-dark` | `#0d0d11` | Page background | `frontend/src/styles.css` |
| `--bg-chrome-dark` | `#0d0d11` | Top bar | `frontend/src/styles.css` |
| `--bg-surface-dark` | `#16171d` | Panels, inputs | `frontend/src/styles.css` |
| `--bg-elevated-dark` | `#1e1f26` | Hover, selected mode, raised surfaces | `frontend/src/styles.css` |
| `--bg-code-dark` | `#08080b` | Code output background | `frontend/src/styles.css` |
| `--border-subtle-dark` | `#252525` | Hairlines, dividers (not a control border) | `frontend/src/styles.css` |
| `--border-strong-dark` | `#252525` | Top bar bottom border, connectors | `frontend/src/styles.css` |
| `--control-border-dark` | `#6b7280` | Border of selects, inputs, textarea, secondary buttons, mode switch (3:1) (3.70:1 on panel, 4.01:1 on base) | `frontend/src/styles.css` |
| `--text-primary-dark` | `#e5e7eb` | Body and headings | `frontend/src/styles.css` |
| `--text-secondary-dark` | `#9ca3af` | Secondary text, metadata | `frontend/src/styles.css` |
| `--text-muted-dark` | `#8b929e` | Muted text (5.71:1 on panel, 5.24:1 on elevated) | `frontend/src/styles.css` |
| `--accent-dark` | `#e5a93c` | Amber: what is active (current link, selected model or mark, running stage, "ahora"), primary action, focus ring | `frontend/src/styles.css` |
| `--accent-hover-dark` | `#f0b954` | Accent hover | `frontend/src/styles.css` |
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

## Colors — light primitives

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--bg-canvas-light` | `#f6f5f0` | Page background | `frontend/src/styles.css` |
| `--bg-chrome-light` | `#eeede7` | Top bar | `frontend/src/styles.css` |
| `--bg-surface-light` | `#ffffff` | Panels, inputs | `frontend/src/styles.css` |
| `--bg-elevated-light` | `#f1efe9` | Hover, selected mode, raised surfaces | `frontend/src/styles.css` |
| `--bg-code-light` | `#f4f3ee` | Code output background | `frontend/src/styles.css` |
| `--border-subtle-light` | `#dfdCD3` | Hairlines, dividers (not a control border) | `frontend/src/styles.css` |
| `--border-strong-light` | `#c5c0b4` | Top bar bottom border, connectors | `frontend/src/styles.css` |
| `--control-border-light` | `#737985` | Border of selects, inputs, textarea, secondary buttons, mode switch (3:1) (4.01:1 canvas, 3.73:1 chrome, 4.37:1 surface, 3.80:1 elevated) | `frontend/src/styles.css` |
| `--text-primary-light` | `#14171f` | Body and headings | `frontend/src/styles.css` |
| `--text-secondary-light` | `#4d5565` | Secondary text, metadata | `frontend/src/styles.css` |
| `--text-muted-light` | `#636a77` | Muted text (4.99:1 canvas, 4.64:1 chrome, 4.73:1 elevated, 5.44:1 surface) | `frontend/src/styles.css` |
| `--accent-light` | `#9c5a0b` | Amber: what is active (current link, selected model or mark, running stage, "ahora"), primary action, focus ring (4.96:1 canvas, 4.61:1 chrome, 4.71:1 elevated, 5.41:1 surface; white on it 5.41:1) | `frontend/src/styles.css` |
| `--accent-hover-light` | `#7f4708` | Accent hover (white on it 7.48:1) | `frontend/src/styles.css` |
| `--accent-tint-light` | `rgba(180, 105, 14, 0.1)` | Selected row / selection background | `frontend/src/styles.css` |
| `--accent-ink-light` | `#ffffff` | Text on accent fill | `frontend/src/styles.css` |
| `--status-run-light` | `#9c5a0b` | RUNNING (amber) | `frontend/src/styles.css` |
| `--status-ok-light` | `#1a7433` | COMPLETED (muted green) (4.99–5.85:1) | `frontend/src/styles.css` |
| `--status-err-light` | `#b3362e` | FAILED; cancel action (muted red) (5.14–6.03:1) | `frontend/src/styles.css` |
| `--status-cancel-light` | `#4d5565` | CANCELLED (neutral, with hollow square) | `frontend/src/styles.css` |
| `--model-1-light` | `#2766ad` | Model identity 1 (blue, circle) (≥ 4.86:1) | `frontend/src/styles.css` |
| `--model-2-light` | `#7448b8` | Model identity 2 (violet, square) (≥ 4.86:1) | `frontend/src/styles.css` |
| `--model-3-light` | `#137274` | Model identity 3 (teal, triangle) (≥ 4.86:1) | `frontend/src/styles.css` |
| `--ramp-1-light` | `#4d9160` | History stacked bar, completed, light green (position 0) (3.23–3.79:1) | `frontend/src/styles.css` |
| `--ramp-2-light` | `#1a7433` | History stacked bar, completed, medium green (positions 1 and 3) | `frontend/src/styles.css` |
| `--ramp-3-light` | `#1e5c33` | History stacked bar, completed, dark green (position 2) (6.80–7.97:1) | `frontend/src/styles.css` |
| `--scroll-track-light` | `#e7e5de` | Scrollbar track | `frontend/src/styles.css` |
| `--scroll-thumb-light` | `#9ca3af` | Scrollbar thumb | `frontend/src/styles.css` |

## Colors — semantic aliases (what components consume)

Every alias below resolves as `light-dark(var(--<name>-light), var(--<name>-dark))` (`@supports (color: light-dark(white, black))` block of `frontend/src/styles.css`; the light primitives otherwise).

| Token | Value | Source |
| --- | --- | --- |
| `--bg-canvas` | `light-dark(var(--bg-canvas-light), var(--bg-canvas-dark))` | `frontend/src/styles.css` |
| `--bg-chrome` | `light-dark(var(--bg-chrome-light), var(--bg-chrome-dark))` | `frontend/src/styles.css` |
| `--bg-surface` | `light-dark(var(--bg-surface-light), var(--bg-surface-dark))` | `frontend/src/styles.css` |
| `--bg-elevated` | `light-dark(var(--bg-elevated-light), var(--bg-elevated-dark))` | `frontend/src/styles.css` |
| `--bg-code` | `light-dark(var(--bg-code-light), var(--bg-code-dark))` | `frontend/src/styles.css` |
| `--border-subtle` | `light-dark(var(--border-subtle-light), var(--border-subtle-dark))` | `frontend/src/styles.css` |
| `--border-strong` | `light-dark(var(--border-strong-light), var(--border-strong-dark))` | `frontend/src/styles.css` |
| `--control-border` | `light-dark(var(--control-border-light), var(--control-border-dark))` | `frontend/src/styles.css` |
| `--text-primary` | `light-dark(var(--text-primary-light), var(--text-primary-dark))` | `frontend/src/styles.css` |
| `--text-secondary` | `light-dark(var(--text-secondary-light), var(--text-secondary-dark))` | `frontend/src/styles.css` |
| `--text-muted` | `light-dark(var(--text-muted-light), var(--text-muted-dark))` | `frontend/src/styles.css` |
| `--accent` | `light-dark(var(--accent-light), var(--accent-dark))` | `frontend/src/styles.css` |
| `--accent-hover` | `light-dark(var(--accent-hover-light), var(--accent-hover-dark))` | `frontend/src/styles.css` |
| `--accent-tint` | `light-dark(var(--accent-tint-light), var(--accent-tint-dark))` | `frontend/src/styles.css` |
| `--accent-ink` | `light-dark(var(--accent-ink-light), var(--accent-ink-dark))` | `frontend/src/styles.css` |
| `--status-run` | `light-dark(var(--status-run-light), var(--status-run-dark))` | `frontend/src/styles.css` |
| `--status-ok` | `light-dark(var(--status-ok-light), var(--status-ok-dark))` | `frontend/src/styles.css` |
| `--status-err` | `light-dark(var(--status-err-light), var(--status-err-dark))` | `frontend/src/styles.css` |
| `--status-cancel` | `light-dark(var(--status-cancel-light), var(--status-cancel-dark))` | `frontend/src/styles.css` |
| `--model-1` | `light-dark(var(--model-1-light), var(--model-1-dark))` | `frontend/src/styles.css` |
| `--model-2` | `light-dark(var(--model-2-light), var(--model-2-dark))` | `frontend/src/styles.css` |
| `--model-3` | `light-dark(var(--model-3-light), var(--model-3-dark))` | `frontend/src/styles.css` |
| `--ramp-1` | `light-dark(var(--ramp-1-light), var(--ramp-1-dark))` | `frontend/src/styles.css` |
| `--ramp-2` | `light-dark(var(--ramp-2-light), var(--ramp-2-dark))` | `frontend/src/styles.css` |
| `--ramp-3` | `light-dark(var(--ramp-3-light), var(--ramp-3-dark))` | `frontend/src/styles.css` |
| `--scroll-track` | `light-dark(var(--scroll-track-light), var(--scroll-track-dark))` | `frontend/src/styles.css` |
| `--scroll-thumb` | `light-dark(var(--scroll-thumb-light), var(--scroll-thumb-dark))` | `frontend/src/styles.css` |

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--shadow-elevated` | `var(--shadow-elevated-dark)` | Declared in `:root`; the light value is applied through the meta override. No stylesheet under `frontend/src/app/` uses it (found by search) | `frontend/src/styles.css` |

## Color roles (S8)

Color carries meaning, never decoration (`odd/tasks/observatorio.md` S8). Observed in the component CSS:

| Role | Token | Where | Source |
| --- | --- | --- | --- |
| Active | `--accent` | current nav link underline (`a.active`), selected model row border and underline, selected mark ring, running stage and "ahora" line, selected row `inset 2px 0 0` | `topbar.css`, `observatory-instruments.css`, `observatory-chart.css`, `pipeline-stage.css`, `history-panel.css` |
| Completed | `--status-ok` | waterfall bar (`.bar-measured[data-status='COMPLETED']`), ✓ symbol | `pipeline-stage.css`, `status-mark.ts` |
| Error | `--status-err` | failed bar, ✕ symbol and word, danger button, error state left edge | `pipeline-stage.css`, `status-mark.ts`, `composer.css`, `history-panel.css` |
| Cancelled | `--status-cancel` (waterfall, history) / `--text-secondary` (Observatorio) | neutral bar; hollow □ plus the word | `pipeline-stage.css`, `history-panel.css`, `status-mark.ts`, `observatory-chart.css` |
| Model identity | `--model-1..3` | mark, glyph, name and median tick; shape circle, square, triangle by `index % 3` | `observatory-chart.css`, `model-glyph.ts` |
| Completed share of a run | `--ramp-1..3` | history stacked bar by stage position (light, medium, dark green) | `history-panel.css` |

Status is never color alone: symbol or shape plus the word (`status-mark.ts`, `.st` in `history-panel.css`).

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
- Sizes in use (`frontend/src/app/**/*.css`): `0.8125rem` is the dominant UI size (labels, buttons, tables, the whole
  Observatorio page); `0.75rem` table heads, panel labels and secondary meta; `0.875rem` Observatorio panel titles
  (`observatory-page.css`); `0.9375rem` the brand name (`topbar.css`); `1rem` the `/historial` h1
  (`pages/history-page/history-page.css`); `1.125rem` the workbench and run-detail titles (`workbench-header.css`,
  `run-detail-page.css`). Weights `400`, `500`, `600`, `700`. Numeric data uses `.tabular` →
  `font-variant-numeric: tabular-nums` (`frontend/src/styles.css`); the Observatorio uses `.num` with
  `--font-mono` and `tabular-nums` in each of its components.

## Spacing

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--space-1` | `0.25rem` | 4px | `frontend/src/styles.css` |
| `--space-2` | `0.5rem` | 8px | `frontend/src/styles.css` |
| `--space-3` | `0.75rem` | 12px | `frontend/src/styles.css` |
| `--space-4` | `1rem` | 16px | `frontend/src/styles.css` |
| `--space-5` | `1.5rem` | 24px | `frontend/src/styles.css` |
| `--space-6` | `2rem` | 32px | `frontend/src/styles.css` |

The Observatorio components use fixed pixel paddings (`12px`, `8px`, `6px`) instead of these tokens (`observatory-*.css`).

## Radius

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--radius-sm` | `6px` | Buttons, inputs, skip link, mode switch | `frontend/src/styles.css` |
| `--radius-md` | `10px` | Declared in `:root` | `frontend/src/styles.css` |
| `--radius-lg` | `14px` | Declared in `:root` | `frontend/src/styles.css` |

The Observatorio's selects use `3px` (`observatory-filters.css`); its visibility checkbox `3px` (`observatory-instruments.css`).

## Shadows

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--shadow-elevated-dark` | `0 12px 32px rgba(0, 0, 0, 0.38)` | Declared; not used by any component stylesheet | `frontend/src/styles.css` |
| `--shadow-elevated-light` | `0 8px 24px rgba(20, 23, 31, 0.08)` | Declared; not used by any component stylesheet | `frontend/src/styles.css` |

The only `box-shadow` declarations under `frontend/src/app/` are `inset 2px 0 0` selection edges (`composer.css`,
`history-panel.css`, `pipeline-stage.css`, `stage-output.css`).

## Component-scoped custom properties

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--wf-name` | `13rem` | Waterfall: stage-name column | `frontend/src/app/components/pipeline-stage/pipeline-stage.css` |
| `--wf-value` | `10.5rem` | Waterfall: value column (fits "En curso 123.45 s") | `frontend/src/app/components/pipeline-stage/pipeline-stage.css` |
| `--wf-gap` | `var(--space-4)` | Waterfall: column gap | `frontend/src/app/components/pipeline-stage/pipeline-stage.css` |

No other component stylesheet under `frontend/src/app/` declares custom properties.

## Shared primitives (`frontend/src/styles.css`)

- `.section-label` — the **single** section-label style: `--font-sans`, `0.8125rem`, weight `600`, `letter-spacing: 0`,
  `text-transform: none`, `--text-secondary`. No uppercase, no mono; mono is for numbers and code only.
- `.compact-label` — form labels: `0.8125rem`, weight `500`, `--text-secondary`.
- `.control-select` — `--bg-surface`, `1px solid --control-border`, `--radius-sm`, min height `36px`, `0.8125rem`.
- `.ghost-btn` / `.icon-btn` — transparent, `1px solid --control-border`, `--radius-sm`, padding `0 0.625rem`,
  `0.8125rem` / `500`, `--text-primary`; hover `--bg-elevated`; disabled opacity `0.55`; inline SVG `15px`;
  transition `150ms ease`.
- `.status-dot` — `7px` circle, `--text-muted` by default, `--status-*` by `data-status`.
- `.status-pill` — `0.76rem` / `600`, radius `999px`, `1px solid --border-subtle`; border and text take `--status-*`.
- `.tabular`, `.visually-hidden`, `.skip-link` (accent fill, `--accent-ink`, `--radius-sm`).

## Navigation bar (`frontend/src/app/components/topbar/topbar.css`, `topbar.html`)

The top bar is navigation only and identical on every page ([ADR 0008](../docs/adr/0008-pages-with-one-job-and-a-navigation-only-top-bar.md)); it no longer holds the mode switch or the model select.

- One row, `min-height: 40px`, `--bg-chrome`, bottom `1px solid --border-strong`, horizontal padding `--space-3`.
- Brand: 20px mark (three 4px squares in `--accent`, `--status-ok`, `--text-primary` on a `--border-strong` line) and the name at `0.9375rem` / `700`.
- Links (Workbench, Historial, Observatorio) inside `<nav aria-label="Principal">`: `0.8125rem` / `500`, `--text-secondary`, padding `0 0.625rem`, min height `39px`; hover `--text-primary` on `--bg-elevated`; the current one (`aria-current="page"`, class `active`) is `--text-primary` with a `2px` bottom border in `--accent`.
- Theme toggle: `.icon-btn` pushed to the right (`margin-left: auto`).
- Under `759px` links get min height `44px`; under `479px` the brand name is visually hidden and the mark stays.

## Buttons and controls

- `.primary-btn` (`composer.css`) — `--accent` fill, `--accent-ink` text, no border, `--radius-sm`; hover `--accent-hover`.
- `.danger-btn` (`composer.css`) — `--bg-surface`, `--status-err` text and `1px` border, `--radius-sm`. Never white on red.
- Segmented `.mode-switch` / `.mode-btn` (`composer.css`, now in the Especificación column): `1px solid --control-border` frame and dividers, `--radius-sm`; buttons `0.8125rem` / `500`, `--text-secondary`; `aria-pressed="true"` → `--bg-elevated`, `--text-primary`, weight `600`.
- Prompt textarea (`composer.css`): `1px solid --control-border`, `--radius-sm`, min height `220px`.

## Observatorio components (`frontend/src/app/pages/observatory-page/`, `components/observatory-*/`)

Layout (`observatory-page.css`): three columns `240px` | chart | `300px` (panels "Instrumentos" and "Lectura" on `--bg-surface`, the chart on `--bg-canvas`), the "Bitácora" and a status line as the footer; `1px solid --border-subtle` between areas, no shadows. Under `1099px` the side panels go below the chart in two columns; under `759px`, in one. Panel headers `min-height: 32px` (the chart header `40px`); titles `0.875rem` / `600`.

| Component | Rules found | Source |
| --- | --- | --- |
| Filters | Two selects, `28px` high, `0.8125rem`, `1px solid --control-border`, `3px` radius, background `--bg-canvas`; observation count right-aligned in mono; `44px` high under `759px` | `observatory-filters.css` |
| Instruments | Table with rows `28px`; model name coloured `--model-1..3`; selected row `2px` left border and `2px` underline in `--accent`; hidden model's cells in `--text-secondary`; visibility box `20px` (`44px` under `759px`) with `1px solid --control-border` and the model glyph when checked | `observatory-instruments.css` |
| Model glyph | 12px SVG: circle (`--model-1`), square (`--model-2`), triangle (`--model-3`); decorative (`aria-hidden`) | `model-glyph.ts` |
| Chart | One band per stage separated by `1px --border-subtle`; grid `--border-subtle`; axis `--control-border`; marks 24px hit area (44px under `760px` width); selected mark `1.5px` amber outline, focused mark `2px` amber ring; median tick `2.5px` stroke in the model hue; failed ✕ in `--status-err`; cancelled hollow □ in `--text-secondary` | `observatory-chart.css`, `observatory-chart.html`, `observatory-chart.ts` |
| Readout | Rows `28px` separated by `--border-subtle`; labels `0.75rem` `--text-secondary`, values mono right-aligned; "Elegible" ✓ in `--status-ok`, ✕ in `--status-err`; stage list with `2px` left edge in `--accent` for the current one; the rule for "Mejor" as one `0.75rem` line | `observatory-readout.css`, `observatory-readout.html` |
| Status mark | Symbol plus word: ✓ `--status-ok`, ✕ `--status-err`, □ `--text-secondary` | `status-mark.ts` |
| Bitácora | Table, rows `28px` (`44px` under `759px`), head `0.75rem` `--text-secondary`; the whole row is the link (`a::after` covers the row), hover `--bg-elevated`, focus `2px --accent` outline | `observatory-log.css` |

## Component rules (observed)

- Focus: `:where(a, button, input, select, textarea, pre[tabindex]):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }` (`frontend/src/styles.css`).
- Targets: `button` min 36×36px; `button, select` 44×44px under `(pointer: coarse)` (`frontend/src/styles.css`).
- Motion: `prefers-reduced-motion: reduce` neutralises animations/transitions globally (`frontend/src/styles.css`).
- Selection uses `--accent-tint`; caret uses `--accent` (`frontend/src/styles.css`).
- Surfaces: hairlines, no cards. Tables: head bottom border, rows `44px` with `--border-subtle` separators in the history, numeric cells right-aligned in mono tabular; selected row `--accent-tint` + `inset 2px 0 0 --accent` (`history-panel.css`).
- Waterfall (`pipeline-stage.css`): measured bar `16px` high filled with `--status-ok` / `--status-err` / `--status-cancel` by status; median as a dashed `1px --text-secondary` ghost bar; the running bar is a `135deg` hatch of `--accent` and `--bg-canvas`; the "ahora" line is `2px --accent`.
- History stacked bar (`history-panel.css`): completed segments use the green ramp by position; failed `--status-err`; cancelled `--status-cancel`.
- Empty/error state: `.history-state` — dashed `--border-strong` box, `--radius-sm`; error variant has a `2px --status-err` left edge (`history-panel.css`).
- Status vocabulary (`frontend/src/app/core/utils/formatters.ts` `statusLabel`): Pendiente, En curso, Completado, Error, Cancelado.
- Durations (`formatters.ts` `formatSeconds`): `< 1000` → `"862 ms"`, else seconds with 1 decimal → `"56.1 s"`, `null` → `"—"`.

## Findings recorded during sync

- Changed since the previous sync (`394878c`, commit `01c8e1a`): dark tokens moved to `#0d0d11` / `#16171d` / `#252525`; `--control-border`, `--status-cancel`, `--model-1..3` and `--ramp-1..3` added; `--status-warn` removed; `--status-run` is now amber.
- `--shadow-elevated*`, `--radius-md` and `--radius-lg` are declared but no stylesheet under `frontend/src/app/` consumes them (found by search at `e7a13ae`).
- `--border-subtle-light` is written `#dfdCD3` (mixed case) in `frontend/src/styles.css`; recorded verbatim.
- The previous `odd/tasks/redesign-instrument-console.md` findings (T3/T5) still hold: `.danger-btn` renders `--status-err` on `--bg-surface`; the light `text-muted` and `accent` were darkened for AA.
