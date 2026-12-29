# Observatorio (literal): which model performs best per stage

Objective: Build the `/observatorio` page as a literal observation instrument: every run is an observation, every model an instrument, every pipeline stage a band. It answers one question: which model performs best per stage (latency and completion rate, with n always shown).
Branch: `feat/observatorio` (stacked on `feat/history-page` @ `468b62a`, unpushed) | Runners: `mvn -f backend/pom.xml test`, `CI=true pnpm --dir frontend test --watch=false`, `pnpm --dir frontend build`.

## Specs

- **S1 (Layout):** the user's prompt, verbatim: "Necesito construir la interfaz de [NOMBRE DE LA PANTALLA]. ANTES de escribir código, actúa en modo diseño: 1. Propón la distribución exacta (layout) en un esquema simple (header, paneles laterales, área principal y pie)." Layout: header (40px: title, pipeline and period filters, observation count), left panel "Instrumentos" (models), main area "Carta de observación" (one band per stage on a shared time axis, one mark per observed step, median tick per model), right panel "Lectura" (stats for the selected stage and model plus the rule for "Mejor"), footer made of the "Bitácora" (the last observations as a table, each row linking to `/historial/:id`) and a status line. Narrow screens: side panels go below the chart.
- **S2 (Visual tokens):** verbatim: "Estilo: dark mode sobrio y mate, estilo herramienta de ingeniería (minimalista, alta legibilidad). Colores: fondo base #0D0D11, superficies/paneles #16171D, bordes 1px #252525, texto principal #E5E7EB, texto secundario #9CA3AF, un único color de acento discreto. Prohibido: gradientes neón, glow/brillos, sombras pesadas, tarjetas infladas con mucho padding innecesario." And: "Tipografía y densidad: bordes finos en lugar de tarjetas con sombra, espaciado compacto y jerarquía clara usando tamaño y peso de fuente."
- **S3 (Decisions, "hace lo recomendable"):** the user answered the parent's four confirmation questions with: "de todo lo que me preguntas para confirmar, hace lo recomendable." The recommended answers applied: (1) the interpretation "ejecución = observación, modelo = instrumento, etapa = banda" is confirmed; (2) the single accent is the amber the app already uses (`--accent-dark` `#e5a93c`); (3) the new tokens go app-wide through `frontend/src/styles.css` (no second palette), then contrast is re-measured; control borders get one extra token near `#6B7280` (3:1), because `#252525` is only ~1.2:1 on a panel and so serves as a divider; error and cancelled use symbols and text, not extra hues; (4) a dev-only seed of sample runs in a separate database, so the real history is never touched.
- **S4 (The "Mejor" rule):** among models with n ≥ 3 observations in the stage and ≥ 80 % of steps COMPLETED, the lowest median duration wins; otherwise "n<3: insuficiente" (never an invented score). n is shown wherever a number is shown. The data is `GET /api/runs` (`steps[]`), with no backend contract change.
- **S5 (Dev seed):** about 60 deterministic sample runs across the 3 pipelines and 3 models (qwen3:8b, llama3.2:3b, mistral:7b), spread over several weeks, with realistic per-stage durations, some FAILED/CANCELLED steps, and at least one model that improves over time. Active only under the Spring profile `seed`, which uses a separate database file; the default profile and the Docker image never seed.
- **S6 (Accessibility):** the chart has a text equivalent (the Bitácora table), keyboard navigation between marks, visible focus, WCAG AA, reduced motion, a title and focus on navigation, and a single live region.

## Tasks

- [ ] **T0** (`S1`,`S2`,`S3`) — route: `gentle-ai-worker` — One artboard in the canvas (`design/observatorio-carta/`). Approval gate: the user approves before T2–T5. Risk: none | Commit: —
- [ ] **T1** (`S5`) — route: `gentle-ai-worker` — Dev seed under the `seed` profile with a separate DB, plus tests. Risk: item 1 (writes data; mitigated: profile-gated, separate DB) | Commit: —
- [ ] **T2** (`S2`,`S3`) — route: `gentle-ai-worker` — App-wide tokens in `styles.css`, with contrast re-measured. Risk: none | Commit: —
- [ ] **T3** (`S4`) — route: `gentle-ai-worker` — Pure helpers `core/utils/observatory.ts` with tests. Risk: none | Commit: —
- [ ] **T4** (`S1`,`S6`) — route: `gentle-ai-worker` — The page: route, top-bar link, chart, instruments, readout, bitácora. Risk: none | Commit: —
- [ ] **T5** — route: `gentle-ai-worker` — Sync `design/system.md`, the docs index and an ADR. Risk: none | Commit: —

## Log

- **L1:** User, verbatim: "No me gusta nada las propuestas que hiciste, estaria bueno que hagamos un observatorio literal, fijate si con este prompt te sale algo:" followed by the prompt quoted in S1 and S2 (it also says "Muestrame la propuesta de layout y los componentes que vas a crear. No modifiques archivos todavía hasta que te confirme.").
- **L2:** The parent proposed the layout, the tokens and the components. The user answered: "de todo lo que me preguntas para confirmar, hace lo recomendable." (S3). The three earlier directions in `design/observatorio/` were rejected; they stay untracked for reference.
