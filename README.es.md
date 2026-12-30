<div align="right">
  <a href="README.md">English</a> | <strong>Español</strong>
</div>

# <img src="frontend/public/favicon.svg" alt="Orkestra" width="34" height="34" align="absmiddle" /> Orkestra

[![CI](https://github.com/ChiaraMadera/Orkestra/actions/workflows/ci.yml/badge.svg)](https://github.com/ChiaraMadera/Orkestra/actions/workflows/ci.yml)
[![Java 21](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)](https://openjdk.org/projects/jdk/21/)
[![Spring Boot 3.3](https://img.shields.io/badge/Spring%20Boot-3.3.5-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?style=flat-square&logo=angular&logoColor=white)](https://angular.dev/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![Ollama](https://img.shields.io/badge/Ollama-Local%20LLM-111111?style=flat-square)](https://ollama.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-D8C27A?style=flat-square)](LICENSE)

Documentación de arquitectura (en inglés): [docs/README.md](docs/README.md) (14 registros de decisiones de arquitectura)

**Orkestra** es una plataforma local de orquestación de **pipelines multi-agente** sobre modelos de [Ollama](https://ollama.com/), construida con **Java 21**, **Spring Boot 3.3** y **Angular 22**. Encadena agentes especializados en tres pipelines (código → tests → review, diagnóstico de bugs → corrección → test de regresión, e historias de usuario → Gherkin), transmite cada etapa en tiempo real vía **Server-Sent Events (SSE)** con cancelación real en caliente y persiste el historial de ejecuciones junto con métricas de latencia por paso en **H2 / JPA**.

![Workbench de Orkestra](docs/screenshots/workbench.png)

<details>
<summary>Más capturas: Historial de ejecuciones y Observatorio de modelos</summary>

#### Historial (`/historial`)
![Historial de Orkestra](docs/screenshots/history.png)

#### Observatorio (`/observatorio`)
![Observatorio de Orkestra](docs/screenshots/observatory.png)

</details>

---

## Aspectos técnicos destacados

- **Arquitectura Hexagonal (Puertos y Adaptadores):** todo el núcleo de agentes, prompts, pipelines y cliente LLM está escrito en Java 21 puro, sin dependencias de Spring ni de Swing. El mismo dominio sirve a la API REST/SSE y a la consola de texto sin duplicar lógica.
- **Orquestación multi-agente tipada:** 8 agentes y 3 pipelines lineales — *Code → Tests → Review* (`code-dev-pipeline`), *Diagnose → Fix → Regression test* (`bugfix-pipeline`) y *Stories → Criteria → Gherkin* (`user-stories-pipeline`) — sobre eventos `sealed interface` de Java 21 (`PipelineEvent`) y contratos inmutables (`record`). Cada paso puede leer la entrada original y todas las salidas previas (`PipelineContext`).
- **Streaming SSE en vivo con cancelación real:** las ejecuciones corren sobre **Virtual Threads** de Java 21 (`Executors.newVirtualThreadPerTaskExecutor()`). Al pulsar **Cancel** en Angular, `AbortController` corta el `fetch` y Spring Boot invoca `Future.cancel(true)` para interrumpir inmediatamente la lectura HTTP hacia Ollama. Un comentario SSE keep-alive cada `app.sse.heartbeat-seconds` (15 por defecto) detecta a los clientes que desaparecen mientras un paso está bloqueado.
- **Historial y métricas persistidas:** cada corrida de pipeline o agente queda guardada en H2 vía Spring Data JPA con salida por etapa, estado, modelo y duración en milisegundos.
- **Cuatro páginas bajo una interfaz Patchbay unificada (Angular 22, 100 % en inglés):** las cuatro vistas comparten una mesa centrada de `1040px` solo oscura (chasis `#131513`, bandejas `#1C1F1B`, pozos `#101210`, acento latón pálido `#D8C27A` y 3 colores bien diferenciados por etapa `#6EA8E6` / `#A98BDB` / `#55BFC2`). El **Workbench** (`/`) combina una mesa de mando en dos columnas (`Pipeline | Agent`, selectores de modelo y objetivo, **Run · Ctrl+Enter** o **Cancel** y ejemplos en reposo) con módulos desplegables por etapa y botón **Copy** arriba a la derecha. **History** (`/historial`) lista las corridas guardadas agrupadas por pipeline o agente con barras de 3 colores y totales en segundos, y `/historial/:id` abre el detalle completo. La barra superior es solo navegación (`Workbench`, `History`, `Observatory`). Construido con Standalone Components, Signals Zoneless, primitivas web modernas (`popover="hint"`, CSS Anchor Positioning, `field-sizing: content`, Container Queries, View Transitions) y contraste WCAG AA.
- **Observatory (`/observatorio`):** compara modelos locales por etapa en módulos de banco de pruebas. Por etapa muestra el veredicto `"Best: …"` (solo compiten modelos con `n ≥ 3` y `≥ 80 %` completadas; gana la menor mediana, sin puntajes inventados) y debajo una fila por modelo (5 tonos y formas SVG distintas `○ □ △ ◇ ⬡`, barra de mediana, puntos interactivos con tooltip `popover="hint"`, línea de evolución y tasa de completadas). Las tablas exactas y el registro quedan plegados en **View data** como equivalente en texto. Se calcula en el navegador desde `GET /api/runs`.

---

## Puesta en marcha rápida

### Requisitos previos
- [Ollama](https://ollama.com/) en ejecución local con al menos un modelo descargado (por ejemplo `ollama pull llama3.2:3b`).

### Opción A — Con Docker Compose (recomendado)

```bash
docker compose up --build
```

- **Workbench Web (Angular + Nginx con proxy SSE):** `http://localhost:4200`
- **API REST & SSE (Spring Boot):** `http://localhost:8080`

> Podés sobreescribir `OLLAMA_URL`, `OLLAMA_MODEL` u `OLLAMA_TIMEOUT_SECONDS` mediante variables de entorno si Ollama corre en otro host o querés usar otro modelo por defecto.

### Opción B — Desarrollo local

Requiere **JDK 21**, **Maven 3.9+**, **Node 22+** y **pnpm**.

```bash
# Terminal 1 — Levantar la API Spring Boot (:8080)
mvn -f backend/pom.xml spring-boot:run

# Terminal 2 — Levantar Angular (:4200 con proxy a :8080)
pnpm --dir frontend install
pnpm --dir frontend start
```

Abrí `http://localhost:4200`: el **Workbench** es donde se escribe. Elegí un pipeline, tomá uno de sus ejemplos (o escribí tu propia entrada) y pulsá **Run** (`Ctrl/Cmd+Enter`). Cada etapa avanza en vivo en su módulo y la corrida queda guardada; revisala en **History** y compará modelos en **Observatory** desde la barra superior.

> **La consola de texto** es el segundo adaptador sobre el mismo núcleo Java: ejecuta agentes individuales (sin pipelines ni historial). La UI web es la única interfaz gráfica.
> ```bash
> mvn -f backend/pom.xml exec:java
> ```

---

## Arquitectura

```text
           ┌───────────────────────┐   ┌──────────────┐
           │ Frontend Angular 22   │   │   Console    │
           │ (Standalone + Signals)│   │   (texto)    │
           └──────────┬────────────┘   └──────┬───────┘
                      │ HTTP REST + SSE       │
                      ▼                       │
           ┌───────────────────────┐          │
           │ Spring Boot 3.3.5 API │          │
           │ Controllers + H2/JPA  │          │
           └──────────┬────────────┘          │
                      └───────────────────────┤
                                              │
                                              ▼
                     ┌────────────────────────────────────────┐
                     │          Núcleo puro (Java 21)         │
                     │  PipelineRegistry · AgentPipelineExec  │
                     │  AgentRegistry    · PromptAgent        │
                     └────────────────────┬───────────────────┘
                                          │ LlmClient (puerto)
                                          ▼
                                    OllamaClient ──► Ollama (/api/generate · /api/tags)
```

### Estructura del monorepo

```text
.
├── backend/
│   ├── Dockerfile            # Build multi-stage Maven + Temurin 21 JRE (no-root)
│   ├── pom.xml               # Java 21 + Spring Boot 3.3.5 + JUnit 5
│   └── src/
│       ├── main/java/org/example/
│       │   ├── agents/       # IAgent, AgentDefinition, AgentRegistry, PromptAgent
│       │   ├── pipeline/     # AgentPipelineExecutor, PipelineEvent (sealed), PipelineRegistry
│       │   ├── prompts/      # Prompts de sistema: desarrollo, bugfix, historias, texto
│       │   ├── client/       # LlmClient (puerto), OllamaClient (streaming, retries, /api/tags)
│       │   ├── config/       # Validación estricta + overrides 12-Factor por env vars
│       │   ├── api/          # Adaptador Spring Boot: REST, SSE, CORS, JPA/H2
│       │   └── ui/           # Adaptador de consola de texto
│       └── test/             # Tests unitarios e integración Spring Boot (MockMvc + H2)
├── frontend/
│   ├── Dockerfile            # Build multi-stage Node 22 + pnpm + Nginx
│   ├── nginx.conf            # Proxy /api/ con proxy_buffering off para SSE en vivo
│   └── src/app/
│       ├── pages/            # workbench, history, run-detail, observatory
│       ├── components/       # topbar (navegación), prompt-bar, run-column, stage-section (columna del Workbench), history-panel, pipeline-stage + output-panel (detalle de corrida), observatory-* (columna del Observatorio)…
│       ├── core/models/      # Contratos TypeScript espejando ApiDtos del backend
│       ├── core/services/    # ApiService, SseStreamService (Fetch + AbortController)
│       ├── core/state/       # WorkbenchStore, RunStore, CatalogStore, HistoryStore (signals de solo lectura + transiciones explícitas)
│       ├── core/utils/       # latency (medianas, escala), stage-row, observatory (mejor modelo por etapa, evolución), presets, formatters…
│       └── app.*             # Shell raíz que conecta los componentes
└── docker-compose.yml
```

---

## API REST y Streaming SSE

| Método | Endpoint | Descripción |
|---|---|---|
| `GET` | `/api/agents` | Lista los agentes registrados (`code-generator`, `text-translator`, `test-generator`, `code-reviewer`, `bug-diagnoser`, `bug-fixer`, `story-writer`, `gherkin-writer`) |
| `GET` | `/api/pipelines` | Lista los pipelines disponibles y sus pasos ordenados (`code-dev-pipeline`: código → tests → review; `bugfix-pipeline`: diagnóstico → corrección → test de regresión; `user-stories-pipeline`: historias con criterios de aceptación → Gherkin) |
| `GET` | `/api/models` | Devuelve el modelo por defecto y los modelos locales instalados en Ollama (`/api/tags`) |
| `POST` | `/api/pipelines/{id}/stream` | Ejecuta un pipeline encadenado emitiendo eventos SSE (`step_started`, `step_chunk`, `step_completed`, `pipeline_completed`, `run_saved`) |
| `POST` | `/api/agents/{id}/stream` | Ejecuta un agente individual por SSE reutilizando el mismo motor y persistencia |
| `GET` | `/api/runs` | Devuelve el historial de ejecuciones ordenado por fecha descendente, con desglose por paso (`steps`: `stepIndex`, `stepId`, `agentId`, `displayName`, `status`, `durationMs`) sin las salidas. Parámetro opcional `limit` (por defecto 500, rango 1..1000; fuera de rango responde HTTP 400) |
| `GET` | `/api/runs/{id}` | Devuelve el detalle completo de una ejecución con salida, estado y latencia de cada paso |

---

## Desafíos técnicos resueltos

- **Cancelación SSE en medio de un stream sin romper JPA:** marcar solo un `AtomicBoolean` al desconectarse el cliente únicamente frenaba el pipeline *entre* etapas, dejando colgado el stream HTTP activo hacia Ollama. Capturando el `Future<?>` del Virtual Thread y llamando a `future.cancel(true)` ante timeout/error/desconexión del `SseEmitter`, se aborta `OllamaClient` al instante; luego se limpia el flag de interrupción (`Thread.interrupted()`) antes de persistir el estado `CANCELLED` en H2.
- **Streaming SSE sin buffering en Nginx dentro de Docker:** el buffering por defecto de Nginx retiene los fragmentos SSE hasta llenar el buffer. Configurar `proxy_buffering off`, `proxy_http_version 1.1` y `proxy_set_header Connection ""` en `frontend/nginx.conf` garantiza entrega token por token en contenedores.
- **Historial por paso sin N+1:** `GET /api/runs` devuelve el desglose por paso de cada corrida en exactamente 2 SELECT: las corridas y un único join sin parámetros sobre todos los pasos, sin columnas LOB, agrupado en memoria. Con `limit` (y el tope por defecto de 500) el join se acota con `createdAt >= ?`: un solo bind constante. Así se evitan tanto las N+1 consultas de detalle como un `IN` que crece con el historial.
- **Cascada con medianas honestas:** el frontend calcula la mediana de cada etapa solo con pasos `COMPLETED` previos del mismo pipeline, emparejados por paso y agente; una etapa sin muestras no muestra barra fantasma en lugar de inventar un número.
- **Conectividad contenedor → Ollama del host:** `Config.load()` incorpora sobreescritura opcional por variables de entorno (`OLLAMA_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_SECONDS`) combinada con `host.docker.internal:host-gateway` en `docker-compose.yml`, sin afectar el desarrollo local ni los tests determinísticos.

---

## Tests

```bash
# Backend — 74 tests JUnit 5 unitarios + integración Spring Boot MockMvc/H2
mvn -f backend/pom.xml test

# Frontend — 322 tests Vitest unitarios y de comportamiento (streaming, cancelación, navegación, historial, Observatory, errores), luego build de producción
pnpm --dir frontend test --watch=false
pnpm --dir frontend build
```

GitHub Actions (`.github/workflows/ci.yml`) corre los tests del backend, el lint, la auditoría de dependencias, los tests y el build del frontend, y un build de las imágenes Docker en cada push y pull request.

Los smoke tests end-to-end (Playwright, en `e2e/`) corren contra el stack real de docker compose con un Ollama falso, por lo que no necesitan GPU ni descargar modelos; el job `e2e` de CI los ejecuta en cada push y pull request. Consulta [`e2e/README.md`](e2e/README.md) para correrlos en local.

---

## Origen y evolución

Este proyecto nació en el **Taller de Agentes de IA** dictado por **Emilio Mayer** en la **Universidad Provincial de Córdoba (UPC)** a partir del [repositorio base del taller](https://github.com/EmilioM1983/taller-aplicaciones-con-ia).

A partir de esa base inicial, evolucionó de forma independiente hacia **Orkestra**:
1. Arquitectura desacoplada (`AgentRegistry`, `PromptAgent`, `LlmClient`), streaming real, reintentos, cancelación y suite de tests automatizados.
2. Motor puro de pipelines multi-agente (`org.example.pipeline`) con nuevos agentes de generación de tests JUnit 5 y code review.
3. Migración a plataforma Fullstack: API REST + SSE en Spring Boot 3.3.5 con Virtual Threads y persistencia H2/JPA.
4. Workbench web en Angular 22, monorepo (`backend/` + `frontend/`) y empaquetado con Docker Compose.
5. Red de seguridad: CI para ambos lados, tests de comportamiento del frontend y la UI dividida en componentes standalone.
6. Rediseño como consola de instrumentos: cascada de latencias, historial agrupado con desglose por etapa y mejoras de contraste.
7. Pipelines de bug fix e historias de usuario, con ejemplos por pipeline y salida de texto legible.
8. Páginas con un trabajo cada una, barra superior solo de navegación, paleta semántica apagada y el Observatorio.
9. Columna de lectura para el Workbench y el Observatorio, y app solo oscura.
10. Rediseño unificado Patchbay (`1040px`, carbón-pizarra + latón pálido `#D8C27A`, 3 colores por etapa, 5 modelos en el Observatorio, primitivas web modernas) y localización completa al inglés ([ADR 0014](docs/adr/0014-patchbay-ui-and-english-localization.md)).

Nació como una app de escritorio Swing en el taller de la UPC; la UI web la reemplazó y la ventana Swing se eliminó después del código (ver [ADR 0013](docs/adr/0013-remove-the-swing-window.md)). El mismo núcleo hexagonal hoy impulsa la UI web y la consola de texto.

---

## Licencia

MIT — ver [LICENSE](LICENSE).
