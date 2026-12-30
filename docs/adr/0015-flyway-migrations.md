---
title: 0015 — Flyway migrations replace ddl-auto=update
owner: TBD
sources:
  - backend/pom.xml
  - backend/src/main/resources/application.properties
  - backend/src/main/resources/db/migration/**
  - backend/src/test/resources/application-test.properties
  - backend/src/test/java/org/example/api/persistence/**
verified: a0c2617
status: current
---

# 0015. Flyway migrations replace `ddl-auto=update`

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** TBD (owner: project maintainer)
- **Affects:** Spring Boot API persistence, every existing `data/agentes-ia` H2 file, tests
- **Resolves:** the open question in [0004](0004-embedded-h2-run-history.md) about a migration tool.

## Context

- Hibernate `ddl-auto=update` silently alters the schema and cannot rename, drop or backfill; it is unsafe for a database that holds a user's run history.
- Users already have an H2 file created by `update`, so the change must never drop or recreate their tables.

## Decision

- Add `org.flywaydb:flyway-core` (version managed by the Spring Boot BOM; H2 support is in core).
- `V1__baseline.sql` creates `pipeline_runs` and `step_runs` exactly as Hibernate generated them for the entities (derived from the real generated DDL).
- `application.properties`: `spring.flyway.enabled=true`, `spring.flyway.baseline-on-migrate=true`, `spring.flyway.baseline-version=1`, `spring.jpa.hibernate.ddl-auto=validate`. The test profile uses the same settings, so the suite runs the real migrations.

## How legacy databases are baselined

- Fresh database: Flyway runs V1.
- Existing non-empty database without `flyway_schema_history`: Flyway records a baseline at version 1 and skips V1; data and tables are untouched. Hibernate `validate` then checks the entities against that schema and fails at startup on a mismatch instead of altering anything.
- Covered by `LegacyDatabaseBaselineTest` (legacy schema plus one run and one step, then Flyway with the production settings) and `FlywayMigrationTest` (V1 applied on a fresh database).

## Adding a migration

1. Change the entity.
2. Add `backend/src/main/resources/db/migration/V<next>__<description>.sql` (H2 SQL; `V2__...`, `V3__...`). Never edit an applied migration, including V1.
3. Run `mvn test`: `validate` fails if the SQL and the entity disagree.

## Consequences

- **Good:** schema changes are explicit, versioned and reviewed; legacy data is safe.
- **Bad:** every mapping change needs a migration; a legacy database whose schema drifted from V1 fails `validate` at startup rather than being fixed automatically. V1 has no explicit indexes beyond the primary keys and the foreign key, as Hibernate generated none.
- **Follow-ups:** none recorded.
