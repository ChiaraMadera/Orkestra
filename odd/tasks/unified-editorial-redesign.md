# Redesign: Unified Editorial Instrument

Objective: Unify all 4 Orkestra routes (`/`, `/historial`, `/historial/:id`, `/observatorio`) under the 928px reading-column editorial instrument design system, strengthen primary CTA hierarchy, eliminate CSS duplication/dead tokens, and modernize UI primitives with Modern Web Guidance (Popover + CSS Anchor Positioning, `field-sizing: content`, `interpolate-size: allow-keywords`, View Transitions, Container Queries, forced-colors, and `color-mix(in oklab)`).
Branch: `feat/unified-editorial-redesign` (from `main` @ `3c3b9fc`) | Runners: `CI=true pnpm --dir frontend test --watch=false`, `pnpm --dir frontend build`.

## Specs

- **S1 (Unify `/historial` and `/historial/:id` into reading column):** Migrate `HistoryPage` and `RunDetailPage` from the legacy full-width console/waterfall layout into the shared 928px `.reading-column` visual language (hairlines, no cards/shadows, consistent rhythm and responsive breakpoints), preserving all existing behavior, table semantics, retry/empty states, and "Usar esta especificación" flow. Fix `run-detail-page` so monospace is restricted to numbers, durations, IDs, and code.
- **S2 (Visual hierarchy, CSS deduplication & 5-model palette):** Give primary actions (`Ejecutar` in `prompt-bar` and `Usar esta especificación` in `run-detail-page`) a solid amber fill (`--accent` `#E5A93C` with `--accent-ink` `#0D0D11`), keeping all other controls quiet. Deduplicate `.column` → `.reading-column` and `.selw` → `.quiet-select`, remove dead tokens/classes (`--radius-md/lg`, `--shadow-elevated`, unused button/select classes), expand Observatorio model identity tokens from 3 to 5 muted accessible colors (`--model-1..5`) with distinct point shapes so >3 models do not collide.
- **S3 (Modern CSS & form primitives):** Apply `field-sizing: content` with vertical bounds (`min-block-size: 4lh`, `max-block-size: 14lh`, `width: 100%`) to the prompt `<textarea>` and `max-inline-size` + progressive `appearance: base-select` to `.quiet-select`; opt into `interpolate-size: allow-keywords` for smooth disclosure/details transitions (respecting `prefers-reduced-motion`); add `text-wrap: balance/pretty`, `scrollbar-gutter: stable`, container queries (`container-type: inline-size`) on dense rows, `@media (forced-colors: active)` fallbacks, and `color-mix(in oklab, ...)` hover tints.
- **S4 (Native Popover/Anchor tooltip & View Transitions):** Replace manual `position: fixed` JS placement on `observatory-tooltip` with native `popover="hint"` + CSS Anchor Positioning (`@supports (position-area: block-start)` with safe fallback) satisfying WCAG 1.4.13 (dismissible, hoverable, persistent). Enable Angular `withViewTransitions()` for smooth continuity between `/historial` and `/historial/:id` while preserving programmatic focus on the destination `<h1>`, and remove duplicate `tabindex="-1"` on `observatory-page`.

## Tasks

- [x] **T1** (`S1`, `S2`) — route: inline — Unify `/historial` and `/historial/:id` to `.reading-column`, solid amber primary CTA, deduplicate CSS/dead tokens, 5-model palette + distinct shapes, update tests. Risk: none | Commit: `bd70031`
- [x] **T2** (`S3`) — route: inline — Modernize CSS primitives (`field-sizing: content`, `appearance: base-select` progressive enhancement, `interpolate-size: allow-keywords`, `text-wrap`, `scrollbar-gutter`, container queries, `forced-colors`, `color-mix(in oklab)`), update tests. Risk: none | Commit: `aca25cb`
- [x] **T3** (`S4`) — route: inline — Migrate `observatory-tooltip` to `popover="hint"` + CSS Anchor Positioning with fallback, enable `withViewTransitions()` with focus preservation, verify `observatory-page` focus target, update tests and `design/system.md`. Risk: none | Commit: pending

## Log

- **L1:** User request verbatim: "Podes revisar la interfaz de usuario y usar /modern-web-guidance /frontend-design para hacerme una propuesta de rediseño ?" followed by approval: "hacelo, no lo apliques directo a main, usa una rama"
- **L2:** Verified `observatory-page.html` `<main tabindex="-1">` is intentional (`observatory-page.ts:124,129` focuses `<main>` after retry/widen buttons unmount; asserted by `workbench.observatory.spec.ts:916`), so it was preserved.
