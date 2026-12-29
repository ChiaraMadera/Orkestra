# Orkestra — Design system (sync)

Source of truth, read-only: `frontend/src/styles.css` (all custom properties are declared in its `:root`).
`frontend/src/app/app.css` declares **no** custom properties; it only consumes them. Values below are copied
verbatim from the source (including casing). Nothing here is invented.

Theme model (from `frontend/src/styles.css`): dark is the default (`color-scheme: dark`); each semantic token
resolves with `light-dark(<light>, <dark>)` when supported, and to the light primitives when
`<meta name="color-scheme" content="light">` is the first meta in head.

## Colors — dark primitives

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--bg-canvas-dark` | `#0a0c10` | Page background | `frontend/src/styles.css` |
| `--bg-chrome-dark` | `#10131a` | Top bar, side panels | `frontend/src/styles.css` |
| `--bg-surface-dark` | `#141821` | Panels, cards, inputs | `frontend/src/styles.css` |
| `--bg-elevated-dark` | `#1b212e` | Hover, raised surfaces | `frontend/src/styles.css` |
| `--bg-code-dark` | `#07090d` | Code output background | `frontend/src/styles.css` |
| `--border-subtle-dark` | `#232936` | Hairlines, dividers | `frontend/src/styles.css` |
| `--border-strong-dark` | `#343e52` | Control borders, connectors | `frontend/src/styles.css` |
| `--text-primary-dark` | `#f2f4f8` | Body and headings | `frontend/src/styles.css` |
| `--text-secondary-dark` | `#98a2b3` | Secondary text, metadata | `frontend/src/styles.css` |
| `--text-muted-dark` | `#768195` | Muted text (4.98:1 on canvas, 4.73:1 chrome, 4.52:1 surface — AA) | `frontend/src/styles.css` |
| `--accent-dark` | `#e5a93c` | Amber accent: primary action, focus ring, selection | `frontend/src/styles.css` |
| `--accent-hover-dark` | `#f0b954` | Accent hover | `frontend/src/styles.css` |
| `--accent-tint-dark` | `rgba(229, 169, 60, 0.12)` | Selected row / selection background | `frontend/src/styles.css` |
| `--accent-ink-dark` | `#0a0c10` | Text on accent fill | `frontend/src/styles.css` |
| `--status-run-dark` | `#60a5fa` | RUNNING | `frontend/src/styles.css` |
| `--status-ok-dark` | `#34d399` | COMPLETED | `frontend/src/styles.css` |
| `--status-err-dark` | `#f87171` | FAILED, cancel action (`.danger-btn` text/border on surface, 6.42:1) | `frontend/src/styles.css` |
| `--status-warn-dark` | `#fbbf24` | CANCELLED / warnings | `frontend/src/styles.css` |
| `--scroll-track-dark` | `#10131a` | Scrollbar track | `frontend/src/styles.css` |
| `--scroll-thumb-dark` | `#364054` | Scrollbar thumb | `frontend/src/styles.css` |

## Colors — light primitives

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--bg-canvas-light` | `#f6f5f0` | Page background (warm technical paper) | `frontend/src/styles.css` |
| `--bg-chrome-light` | `#eeede7` | Top bar, side panels | `frontend/src/styles.css` |
| `--bg-surface-light` | `#ffffff` | Panels, inputs | `frontend/src/styles.css` |
| `--bg-elevated-light` | `#f1efe9` | Hover, raised surfaces | `frontend/src/styles.css` |
| `--bg-code-light` | `#f4f3ee` | Code output background | `frontend/src/styles.css` |
| `--border-subtle-light` | `#dfdCD3` | Hairlines, dividers | `frontend/src/styles.css` |
| `--border-strong-light` | `#c5c0b4` | Control borders | `frontend/src/styles.css` |
| `--text-primary-light` | `#14171f` | Body and headings | `frontend/src/styles.css` |
| `--text-secondary-light` | `#4d5565` | Secondary text | `frontend/src/styles.css` |
| `--text-muted-light` | `#636a77` | Muted text (4.99:1 on canvas, 4.64:1 chrome, 5.44:1 surface — AA) | `frontend/src/styles.css` |
| `--accent-light` | `#9c5a0b` | Bronze accent, also as text (4.96:1 on canvas, 5.41:1 surface; white on it 5.41:1) | `frontend/src/styles.css` |
| `--accent-hover-light` | `#7f4708` | Accent hover (white on it 7.48:1) | `frontend/src/styles.css` |
| `--accent-tint-light` | `rgba(180, 105, 14, 0.1)` | Selection background | `frontend/src/styles.css` |
| `--accent-ink-light` | `#ffffff` | Text on accent fill | `frontend/src/styles.css` |
| `--status-run-light` | `#1d4ed8` | RUNNING | `frontend/src/styles.css` |
| `--status-ok-light` | `#15803d` | COMPLETED | `frontend/src/styles.css` |
| `--status-err-light` | `#b91c1c` | FAILED | `frontend/src/styles.css` |
| `--status-warn-light` | `#a16207` | CANCELLED / warnings | `frontend/src/styles.css` |
| `--scroll-track-light` | `#e7e5de` | Scrollbar track | `frontend/src/styles.css` |
| `--scroll-thumb-light` | `#9ca3af` | Scrollbar thumb | `frontend/src/styles.css` |

## Colors — semantic aliases (what components consume)

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--bg-canvas` | `light-dark(var(--bg-canvas-light), var(--bg-canvas-dark))` | Page | `frontend/src/styles.css` |
| `--bg-chrome` | `light-dark(var(--bg-chrome-light), var(--bg-chrome-dark))` | Chrome | `frontend/src/styles.css` |
| `--bg-surface` | `light-dark(var(--bg-surface-light), var(--bg-surface-dark))` | Surfaces | `frontend/src/styles.css` |
| `--bg-elevated` | `light-dark(var(--bg-elevated-light), var(--bg-elevated-dark))` | Elevated | `frontend/src/styles.css` |
| `--bg-code` | `light-dark(var(--bg-code-light), var(--bg-code-dark))` | Code | `frontend/src/styles.css` |
| `--border-subtle` | `light-dark(var(--border-subtle-light), var(--border-subtle-dark))` | Dividers | `frontend/src/styles.css` |
| `--border-strong` | `light-dark(var(--border-strong-light), var(--border-strong-dark))` | Controls | `frontend/src/styles.css` |
| `--text-primary` | `light-dark(var(--text-primary-light), var(--text-primary-dark))` | Text | `frontend/src/styles.css` |
| `--text-secondary` | `light-dark(var(--text-secondary-light), var(--text-secondary-dark))` | Text | `frontend/src/styles.css` |
| `--text-muted` | `light-dark(var(--text-muted-light), var(--text-muted-dark))` | Text | `frontend/src/styles.css` |
| `--accent` | `light-dark(var(--accent-light), var(--accent-dark))` | Accent | `frontend/src/styles.css` |
| `--accent-hover` | `light-dark(var(--accent-hover-light), var(--accent-hover-dark))` | Accent hover | `frontend/src/styles.css` |
| `--accent-tint` | `light-dark(var(--accent-tint-light), var(--accent-tint-dark))` | Tint | `frontend/src/styles.css` |
| `--accent-ink` | `light-dark(var(--accent-ink-light), var(--accent-ink-dark))` | On-accent | `frontend/src/styles.css` |
| `--status-run` | `light-dark(var(--status-run-light), var(--status-run-dark))` | Status | `frontend/src/styles.css` |
| `--status-ok` | `light-dark(var(--status-ok-light), var(--status-ok-dark))` | Status | `frontend/src/styles.css` |
| `--status-err` | `light-dark(var(--status-err-light), var(--status-err-dark))` | Status | `frontend/src/styles.css` |
| `--status-warn` | `light-dark(var(--status-warn-light), var(--status-warn-dark))` | Status | `frontend/src/styles.css` |
| `--scroll-track` | `light-dark(var(--scroll-track-light), var(--scroll-track-dark))` | Scrollbar | `frontend/src/styles.css` |
| `--scroll-thumb` | `light-dark(var(--scroll-thumb-light), var(--scroll-thumb-dark))` | Scrollbar | `frontend/src/styles.css` |
| `--shadow-elevated` | `var(--shadow-elevated-dark)` | Elevation (dark default; light overrides via meta) | `frontend/src/styles.css` |

## Typography

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--font-sans` | `'IBM Plex Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` | UI text | `frontend/src/styles.css` |
| `--font-mono` | `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` | Numbers, durations, ids, code (never labels) | `frontend/src/styles.css` |

- Base: `font-size: 16px; line-height: 1.5` on `html, body` (`frontend/src/styles.css`).
- Fonts are self-hosted: `frontend/angular.json` (`styles`, lines 28–33) bundles `@fontsource/ibm-plex-sans`
  400/500/600/700 and `@fontsource/jetbrains-mono` 400/500 (versions `^6.0.1` in `frontend/package.json`).
  `frontend/src/index.html` no longer loads remote fonts. Design artboards may not reference external assets, so they
  render with the system fallbacks of the same stacks.
- Sizes in use (`frontend/src/app/**/*.css`): `0.8125rem` is the dominant UI size (labels, buttons, tables);
  `0.75rem` table heads and secondary meta; `1rem` the `/historial` h1 (`pages/history-page/history-page.css`);
  `1.125rem` the workbench and run-detail titles (`workbench-header.css`, `run-detail-page.css`). Weights `400`,
  `500`, `600`, `700`. Numeric data uses `.tabular` → `font-variant-numeric: tabular-nums` (`frontend/src/styles.css`).

## Spacing

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--space-1` | `0.25rem` | 4px | `frontend/src/styles.css` |
| `--space-2` | `0.5rem` | 8px | `frontend/src/styles.css` |
| `--space-3` | `0.75rem` | 12px | `frontend/src/styles.css` |
| `--space-4` | `1rem` | 16px | `frontend/src/styles.css` |
| `--space-5` | `1.5rem` | 24px | `frontend/src/styles.css` |
| `--space-6` | `2rem` | 32px | `frontend/src/styles.css` |

## Radius

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--radius-sm` | `6px` | Buttons, inputs, skip link | `frontend/src/styles.css` |
| `--radius-md` | `10px` | Composer, menus | `frontend/src/styles.css` |
| `--radius-lg` | `14px` | Output panels | `frontend/src/styles.css` |

`frontend/src/app/app.css` also hard-codes `4px`, `2px`, `5px` and `999px` (pills/dots) radii.

## Shadows

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--shadow-elevated-dark` | `0 12px 32px rgba(0, 0, 0, 0.38)` | Elevation, dark | `frontend/src/styles.css` |
| `--shadow-elevated-light` | `0 8px 24px rgba(20, 23, 31, 0.08)` | Elevation, light | `frontend/src/styles.css` |

## Component-scoped custom properties

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--wf-name` | `13rem` | Waterfall: stage-name column | `frontend/src/app/components/pipeline-stage/pipeline-stage.css` |
| `--wf-value` | `10.5rem` | Waterfall: value column (fits "En curso 123.45 s") | `frontend/src/app/components/pipeline-stage/pipeline-stage.css` |
| `--wf-gap` | `var(--space-4)` | Waterfall: column gap | `frontend/src/app/components/pipeline-stage/pipeline-stage.css` |

No other component stylesheet under `frontend/src/app/` declares custom properties.

## Shared primitives (`frontend/src/styles.css`)

- `.section-label` — the **single** section-label style: `--font-sans`, `0.8125rem`, weight `600`, `letter-spacing: 0`,
  `text-transform: none`, `--text-secondary`. No uppercase, no mono; mono is for numbers and code only. Used for
  "Latencia por etapa", "Ejemplos", "Especificación". Table heads use the same style one step smaller (`0.75rem`,
  `history-panel.css`).
- `.compact-label` — form labels: `0.8125rem`, weight `500`, `--text-secondary`.
- `.control-select` — `--bg-surface`, `1px solid --border-strong`, `--radius-sm`, min height `36px`, `0.8125rem`.
- `.ghost-btn` / `.icon-btn` — transparent, `1px solid --border-strong`, `--radius-sm`, padding `0 0.625rem`,
  `0.8125rem` / `500`, `--text-primary`; hover `--bg-elevated`; disabled opacity `0.55`; inline SVG `15px`;
  transition `150ms ease`.
- `.status-dot` — `7px` circle, `--text-muted` by default, `--status-*` by `data-status`.
- `.status-pill` — `0.76rem` / `600`, radius `999px`, `1px solid --border-subtle`; border and text take `--status-*`.
- `.tabular`, `.visually-hidden`, `.skip-link` (accent fill, `--accent-ink`, `--radius-sm`).

## Buttons (`frontend/src/app/components/composer/composer.css`)

- `.primary-btn` — `--accent` fill, `--accent-ink` text, no border, `--radius-sm`, padding `0 0.875rem`, `0.8125rem` /
  `600`; hover `--accent-hover`; disabled opacity `0.45`; SVG `12px`.
- `.danger-btn` — `--bg-surface`, `--status-err` text and `1px` border, `--radius-sm`, padding `0 0.75rem`,
  `0.8125rem` / `600`; hover `--bg-elevated`. Never white on red.
- Segmented `.mode-btn` (`topbar.css`): transparent, `--text-secondary`; `.active` → `--bg-elevated` +
  `--text-primary`; joined by a `--border-subtle` divider inside a `--border-strong` frame.

## Component rules (observed)

- Focus: `:where(a, button, input, select, textarea, pre[tabindex]):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }` (`frontend/src/styles.css`).
- Targets: `button` min 36×36px; `button, select` 44×44px under `(pointer: coarse)` (`frontend/src/styles.css`).
- Motion: `prefers-reduced-motion: reduce` neutralises animations/transitions globally (`frontend/src/styles.css`).
- Selection uses `--accent-tint`; caret uses `--accent` (`frontend/src/styles.css`).
- Surfaces: hairlines, no cards. Top bar `48px`, `--bg-chrome`, bottom `1px solid --border-strong` (`topbar.css`).
  Tables: head bottom `--border-strong`, rows `44px` with `--border-subtle` separators, numeric cells right-aligned in
  mono tabular; selected row `--accent-tint` + `inset 2px 0 0 --accent` (`history-panel.css`).
- Active nav link: `--text-primary` + `inset 0 -2px 0 --accent` (`.history-link.active`, `topbar.css`).
- Status never by color alone: icon (ring / check / cross / square) plus word (`.st`, `history-panel.css`, `topbar.css`).
- Empty/error state: `.history-state` — dashed `--border-strong` box, `--radius-sm`; error variant solid
  `--border-subtle` with `2px --status-err` left edge; title `0.88rem/600`, note `0.84rem` secondary (`history-panel.css`).
- Status vocabulary (`frontend/src/app/core/utils/formatters.ts` `statusLabel`): Pendiente, En curso, Completado, Error, Cancelado.
- Durations (`frontend/src/app/core/utils/formatters.ts` `formatSeconds`): `< 1000` → `"862 ms"`, else seconds with
  1 decimal → `"56.1 s"`, `null` → `"—"`. Dates: `formatShortDate` → `"18:41"` same day, else `"13 may"` (`es-AR`).

## Findings recorded during sync (resolved in `odd/tasks/redesign-instrument-console.md` T3/T5)

- Resolved: `.danger-btn` (now in `frontend/src/app/components/composer/composer.css`) no longer uses `#ffffff`
  on `var(--status-err)` (≈2.8:1 on dark). It renders `--status-err` text and border on `--bg-surface`: 6.42:1 dark.
- Resolved: `--text-muted-dark` `#6b7688` (≈4.26:1) → `#768195`: 4.98:1 on the dark canvas.
- Resolved: `--text-muted-light` `#6b7280` (≈4.43:1) → `#636a77`: 4.99:1 on the light canvas.
- Resolved: `--accent-light` `#b4690e` as text (≈3.87:1) → `#9c5a0b`: 4.96:1 on the light canvas;
  `--accent-hover-light` `#96550a` → `#7f4708` to stay distinguishable.
- Resolved: `frontend/src/index.html` light theme-color is now `#F6F5F0`, matching `--bg-canvas-light` `#f6f5f0`.
- Still present: `--border-subtle-light` is written `#dfdCD3` (mixed case) in `frontend/src/styles.css`; recorded verbatim.
