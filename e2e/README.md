# Orkestra end-to-end tests

Playwright (Chromium) tests that run against the **real** docker compose stack
(nginx frontend on `:4200` + Spring Boot backend on `:8080`) with a **fake Ollama**
(`fake-ollama/server.ts`, plain `node:http`), so no GPU or model download is needed.
Production code is untouched.

## What is covered (`tests/smoke.spec.ts`)

- `GET /api/pipelines` through nginx returns 200 with the catalog.
- The workbench loads the catalog from the backend (pipeline names from the repo, models from the
  fake Ollama), the document carries `Content-Security-Policy` and `X-Content-Type-Options`,
  at least one self-hosted font loads, and there are no console errors, page errors or CSP violations.
- `/historial` and `/observatorio` (lazy routes) render their headings via the top bar links.

## Fake Ollama

Implements only what the backend uses: `GET /api/tags` and `POST /api/generate` (NDJSON streaming, or a
single JSON when `stream: false`). Deterministic text. Environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `FAKE_OLLAMA_PORT` | `11500` | Listening port (binds `0.0.0.0`) |
| `FAKE_OLLAMA_TOKEN_DELAY_MS` | `40` | Pause between streamed tokens |

Playwright starts it automatically (`webServer`, `reuseExistingServer: true`); you can also run
`pnpm fake-ollama` yourself. Requires Node 22.6+ (`--experimental-strip-types`).

## Run locally

The stack is started **outside** Playwright, from the repo root, pointing the backend at the fake Ollama:

```bash
# 1. Fake Ollama (leave running)
cd e2e && pnpm install && pnpm fake-ollama &

# 2. Stack (repo root; ports 4200 and 8080 must be free)
OLLAMA_URL=http://host.docker.internal:11500/api/generate docker compose up -d --build --wait

# 3. Tests
cd e2e
pnpm exec playwright install chromium
pnpm test            # HTML report: pnpm exec playwright show-report

# 4. Tear down
docker compose down -v
kill "$(lsof -ti :11500)"
```

`E2E_BASE_URL` overrides the target (default `http://localhost:4200`).

### Troubleshooting: backend cannot reach the fake Ollama

`docker-compose.yml` maps `host.docker.internal` to the host gateway, so the host must accept container
traffic on port 11500. If a local firewall blocks it, the catalog fails to load (`/api/models` returns 502).
Run the fake Ollama in a container with a published port instead (published ports bypass the host INPUT rules):

```bash
docker run -d --name orkestra-fake-ollama -p 11500:11500 -v "$PWD/fake-ollama:/app:ro" \
  node:22-alpine node --experimental-strip-types /app/server.ts
# tear down: docker rm -f orkestra-fake-ollama
```

## CI

The `e2e` job in `.github/workflows/ci.yml` does the same steps and uploads `e2e/playwright-report` and
`e2e/test-results` as artifacts on failure.
