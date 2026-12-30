---
title: 0013 — Remove the Swing window
owner: TBD
sources:
  - backend/src/main/java/org/example/Main.java
  - backend/src/main/java/org/example/ui/Console.java
  - backend/pom.xml
  - README.md
verified: 40d6304
status: current
---

# 0013. Remove the Swing window

- **Status:** accepted
- **Date:** 2026-12-29 (`8647c81`)
- **Deciders:** the user (project maintainer)
- **Affects:** `Main`, the `ui` package, `backend/pom.xml`, the READMEs and the architecture documents. Updates the interface picture of [0001](0001-hexagonal-core.md) and [0006](0006-web-ui-as-primary-interface.md) without changing their decisions.

## Context

- Until this change the project had three interfaces over the core: the web UI, a Swing window (`AgentUI`, FlatLaf) and the text console. [0006](0006-web-ui-as-primary-interface.md) kept the Swing window as a legacy adapter.
- The window ran single agents only (it used `AgentRegistry`, never `PipelineRegistry`), had no tests, and was reachable only through `mvn -f backend/pom.xml exec:java`.
- `ResultExporter` (export of a result to a timestamped text file) was used only by the window.
- The user, verbatim: "para que hay codigo redundante si no se usaaa".

## Decision

We will remove the Swing window, its FlatLaf dependency and `ResultExporter` with its test, and keep the text console. `Main` now always starts `Console`; the historic `--console` argument is accepted and ignored (`Main.java`). The web UI is the only graphical interface; the console is the second adapter over the same core.

## Alternatives considered

| Option | Why not |
|---|---|
| Keep the window as a legacy adapter (the previous state, [0006](0006-web-ui-as-primary-interface.md)) | It was unused redundant code, per the user. |
| Also remove the console | Not chosen: it is the second adapter over the core and it has tests. |

## Consequences

- **Good:** two adapters instead of three (web API and console); less code and one dependency fewer; the backend suite goes from 66 to 63 tests.
- **Bad:** exporting a result to a timestamped text file no longer exists. The Swing origin of the project stays only in git history.
- **Follow-ups:** none recorded.
