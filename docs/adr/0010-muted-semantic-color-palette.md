---
title: 0010 — Muted semantic color palette
owner: TBD
sources:
  - frontend/src/styles.css
  - frontend/src/index.html
  - frontend/src/app/components/pipeline-stage/pipeline-stage.css
  - frontend/src/app/components/history-panel/history-panel.css
  - frontend/src/app/components/observatory-race/observatory-race.css
  - frontend/src/app/components/observatory-log/status-mark.ts
  - design/system.md
  - odd/tasks/observatorio.md
verified: 03ee780
status: current
---

# 0010. Muted semantic color palette

- **Status:** accepted
- **Date:** 2026-12-29 (tokens and roles `01c8e1a`)
- **Deciders:** the user (project maintainer): tokens in the prompt (S2), then "yo le pondria mas color" (L5); the parent agent chose the roles (S8)
- **Affects:** every component through `frontend/src/styles.css`; the light theme; [design system](../../design/system.md)

## Context

- The user's prompt for the Observatorio (S2, verbatim) fixed the dark theme: "fondo base #0D0D11, superficies/paneles #16171D, bordes 1px #252525, texto principal #E5E7EB, texto secundario #9CA3AF, un único color de acento discreto", and forbade "gradientes neón, glow/brillos, sombras pesadas".
- After seeing the three screens the user said (L5, verbatim): "esta bien, pero la siento con mucho texto y yo le pondria mas color." That amended the single accent (S2) and added S8.
- `#252525` is about 1.2:1 on a panel, so it works as a divider but not as the border of a control (S3).

## Decision

We will use the user's tokens everywhere (S3: app-wide through `styles.css`, no second palette) and add a small muted set where **color carries meaning, never decoration** (S8):

- **Dark base:** `--bg-canvas-dark` `#0d0d11`, `--bg-surface-dark` `#16171d`, `--border-subtle-dark` `#252525`, `--text-primary-dark` `#e5e7eb`, `--text-secondary-dark` `#9ca3af` (`styles.css`). Elevated (`#1e1f26`) and code (`#08080b`) are derived from base and panel by small lightness steps, with no new hue (comment in `styles.css`).
- **Roles:** amber `#e5a93c` (`--accent-dark`) = what is active (current link, selected model or mark, the running stage, "ahora"); green `#78be87` = completed; red `#e5776e` = error; cancelled stays neutral `#9ca3af` with a hollow □; cool hues = model identity in the Observatorio: blue `#6ea8e6`, violet `#a98bdb`, teal `#55bfc2` (`--model-1..3-dark`).
- **Status is never color alone:** ✓ Completado, ✕ Error, □ Cancelado, always with the word (`status-mark.ts`); models also differ by shape ○ □ △ (`model-glyph.ts`).
- **Control border:** one extra token, `--control-border` (dark `#6b7280`: 3.70:1 on the panel, 4.01:1 on the base; light `#737985`), for selects, inputs, the textarea, secondary buttons and the mode switch. `--border-subtle` stays a divider.
- **Light theme kept**, with darker variants so text stays at 4.5:1 or more on canvas, chrome, elevated and surface: green `#1a7433` (4.99–5.85), red `#b3362e` (5.14–6.03), blue `#2766ad`, violet `#7448b8` and teal `#137274` (all at least 4.86); the green ramp of the history bars goes from `#4d9160` (3.23–3.79) to `#1e5c33` (6.80–7.97); the control border has 3.73:1 at worst (L8). Every pair was measured and none failed (L8). The values are the ones written in `styles.css`; no automated test checks them.
- The old tokens `--status-warn` and the blue "running" are gone: running is amber, cancelled is `--status-cancel`.

## Alternatives considered

| Option | Why not |
|---|---|
| The single-accent version (completed neutral grey, running amber, error ✕ and text, cancelled hollow □; S7) | The user found it text-heavy and colorless: "yo le pondria mas color" (L5). |
| The previous palette (canvas `#0a0c10`, surface `#141821`, running blue `#60a5fa`, completed `#34d399`; design system at `394878c`) | The user's prompt specified different base tokens (S2), and S3 applied them app-wide rather than keeping two palettes. |

## Consequences

- **Good:** states and models are told apart at a glance without depending on color alone; one palette for all pages; contrast is recorded next to each token.
- **Bad:** more tokens to keep in sync (`design/system.md` and `design/system.html` copy them by hand). Model hues repeat after three models (`index % 3`, `MODEL_SLOTS`), so a fourth model shares a hue and shape with the first (`model-glyph.ts`).
- **Follow-ups:** none recorded.

## Update 2026-12-29: light theme superseded by 0012

The decision above is kept as written. The light-theme part (the bullet "Light theme kept", the light value of `--control-border` and the light contrast ratios) is superseded by [ADR 0012](0012-dark-only.md): the light variants and the toggle were removed, and `frontend/src/styles.css` declares the dark values only. The roles of the palette (amber = active, green = completed, red = error, neutral □ = cancelled, cool hues = model identity), the dark values, `--control-border` and the rule "status is never color alone" stay.
