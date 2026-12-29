<div align="right">
  <a href="README.md">English</a> | <strong>Español</strong>
</div>

# Orkestra

[![CI](https://github.com/ChiaraMadera/agentes-ia/actions/workflows/ci.yml/badge.svg)](https://github.com/ChiaraMadera/agentes-ia/actions/workflows/ci.yml)
[![Java 21](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)](https://openjdk.org/projects/jdk/21/)
[![Spring Boot 3.3](https://img.shields.io/badge/Spring%20Boot-3.3.5-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?style=flat-square&logo=angular&logoColor=white)](https://angular.dev/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![Ollama](https://img.shields.io/badge/Ollama-Local%20LLM-111111?style=flat-square)](https://ollama.com/)

Documentación de arquitectura (en inglés): [docs/README.md](docs/README.md) (10 registros de decisiones de arquitectura)

**Orkestra** es una plataforma local de orquestación de **pipelines multi-agente** sobre modelos de [Ollama](https://ollama.com/), construida con **Java 21**, **Spring Boot 3.3** y **Angular 22**. Encadena agentes especializados en tres pipelines (código → tests → review, diagnóstico de bugs → corrección → test de regresión, e historias de usuario → Gherkin), transmite cada etapa en tiempo real vía **Server-Sent Events (SSE)** con cancelación real en caliente y persiste el historial de ejecuciones junto con métricas de latencia por paso en **H2 / JPA**.

![Workbench de Orkestra: barra de navegación con Workbench, Historial y Observatorio, columna Especificación con interruptor de modo, modelo, pipeline, prompt y ejemplos, y cascada de latencias por etapa con la mediana discontinua de corridas anteriores](docs/orkestra-demo.png)

![Observatorio de Orkestra con datos de muestra: panel Instrumentos con tres modelos y su n, mediana y porcentaje de completadas, una banda por etapa del pipeline con una marca por observación, panel Lectura con el mejor modelo por etapa y tabla Bitácora con las últimas observaciones](docs/orkestra-observatorio.png)

---

## Aspectos técnicos destacados

- **Arquitectura Hexagonal (Puertos y Adaptadores):** todo el núcleo de agentes, prompts, pipelines y cliente LLM está escrito en Java 21 puro, sin dependencias de Spring ni de Swing. El mismo dominio sirve a la API REST/SSE, la interfaz Swing y la consola CLI sin duplicar lógica.
- **Orquestación multi-agente tipada:** 8 agentes y 3 pipelines lineales, *Código → Tests → Review* (`code-dev-pipeline`), *Diagnóstico → Corrección → Test de regresión* (`bugfix-pipeline`) e *Historias → Criterios → Gherkin* (`user-stories-pipeline`), sobre eventos `sealed interface` de Java 21 (`PipelineEvent`) y contratos inmutables (`record`). Cada paso puede leer la entrada original y todas las salidas previas (`PipelineContext`).
- **Streaming SSE en vivo con cancelación real:** las ejecuciones corren sobre **Virtual Threads** de Java 21 (`Executors.newVirtualThreadPerTaskExecutor()`). Al pulsar **Cancelar** en Angular, `AbortController` corta el `fetch` y Spring Boot invoca `Future.cancel(true)` para interrumpir inmediatamente la lectura HTTP hacia Ollama.
- **Historial y métricas persistidas:** cada corrida de pipeline o agente queda guardada en H2 vía Spring Data JPA con salida por etapa, estado, modelo y duración en milisegundos.
- **Cuatro páginas, un trabajo cada una (Angular 22):** el **Workbench** (`/`) es el único lugar donde se escribe el prompt: columna de especificación (modo, modelo, pipeline o agente, prompt, ejemplos), cascada de latencias por etapa frente a la mediana de corridas anteriores con marcador "ahora" y panel de salida que aparece solo cuando hace falta. **Historial** (`/historial`) lista las corridas guardadas agrupadas por pipeline o agente, con barras apiladas por etapa y totales en segundos, y `/historial/:id` abre una corrida. La barra superior es solo navegación. Standalone Components, Signals con un `WorkbenchStore` de solo lectura provisto una sola vez para que el workbench sobreviva a la navegación, detección de cambios Zoneless, modo oscuro por defecto sin FOUC (`<meta name="color-scheme">` + `light-dark()`) y contraste WCAG AA.
- **Observatorio (`/observatorio`):** qué modelo rinde mejor por etapa. Cada paso guardado es una observación, cada modelo un instrumento y cada etapa una banda: marcas sobre un eje de tiempo compartido, una marca de mediana por modelo, la regla "Mejor" (n ≥ 3 y ≥ 80 % completadas, menor mediana, nunca un puntaje inventado) y una tabla equivalente del gráfico con navegación por teclado entre marcas. Se calcula en el navegador desde `GET /api/runs`; colores semánticos apagados, el estado nunca solo por color.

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

Abrí `http://localhost:4200`: el **Workbench** es donde se escribe. Elegí un pipeline, tomá uno de sus ejemplos (o escribí tu propia entrada) y pulsá **Ejecutar** (Ctrl/Cmd+Enter). Cada etapa avanza en vivo en la cascada y la corrida queda guardada; mirala en **Historial** y compará modelos en **Observatorio** desde la barra superior.

Para ver el Observatorio con datos de muestra en lugar de tu historial real, levantá el backend con el perfil `seed` (solo desarrollo: 60 corridas de muestra en un archivo H2 aparte, `./data/orkestra-seed`; el perfil por defecto y la imagen Docker nunca cargan datos de muestra):

```bash
mvn -f backend/pom.xml spring-boot:run -Dspring-boot.run.profiles=seed
```

> **Modos escritorio y consola heredados** ejecutan agentes individuales sobre el mismo núcleo Java (sin pipelines ni funciones de la consola):
> ```bash
> mvn -f backend/pom.xml exec:java
> mvn -f backend/pom.xml exec:java -Dexec.args="--console"
> ```

---

## Arquitectura

```text
           ┌───────────────────────┐   ┌──────────────┐   ┌──────────────┐
           │ Frontend Angular 22   │   │   AgentUI    │   │   Console    │
           │ (Standalone + Signals)│   │   (Swing)    │   │  (--console) │
           └──────────┬────────────┘   └──────┬───────┘   └──────┬───────┘
                      │ HTTP REST + SSE       │                  │
                      ▼                       │                  │
           ┌───────────────────────┐          │                  │
           │ Spring Boot 3.3.5 API │          │                  │
           │ Controllers + H2/JPA  │          │                  │
           └──────────┬────────────┘          │                  │
                      └───────────────────────┴──────────────────┘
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
│       │   ├── api/          # Adaptador Spring Boot: REST, SSE, CORS, JPA/H2, seed de desarrollo (perfil `seed`)
│       │   └── ui/           # Adaptadores Swing y CLI
│       └── test/             # Tests unitarios e integración Spring Boot (MockMvc + H2)
├── frontend/
│   ├── Dockerfile            # Build multi-stage Node 22 + pnpm + Nginx
│   ├── nginx.conf            # Proxy /api/ con proxy_buffering off para SSE en vivo
│   └── src/app/
│       ├── pages/            # workbench, history, run-detail, observatory
│       ├── components/       # topbar (navegación), composer, pipeline-stage (cascada), history-panel, observatory-*…
│       ├── core/models/      # Contratos TypeScript espejando ApiDtos del backend
│       ├── core/services/    # ApiService, SseStreamService (Fetch + AbortController), ThemeService
│       ├── core/state/       # WorkbenchStore (signals de solo lectura + transiciones explícitas)
│       ├── core/utils/       # latency (medianas, escala), observatory (mejor modelo por etapa), presets, formatters…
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
| `GET` | `/api/runs` | Devuelve el historial de ejecuciones ordenado por fecha descendente, con desglose por paso (`steps`: `stepIndex`, `stepId`, `agentId`, `displayName`, `status`, `durationMs`) sin las salidas |
| `GET` | `/api/runs/{id}` | Devuelve el detalle completo de una ejecución con salida, estado y latencia de cada paso |

---

## Desafíos técnicos resueltos

- **Cancelación SSE en medio de un stream sin romper JPA:** marcar solo un `AtomicBoolean` al desconectarse el cliente únicamente frenaba el pipeline *entre* etapas, dejando colgado el stream HTTP activo hacia Ollama. Capturando el `Future<?>` del Virtual Thread y llamando a `future.cancel(true)` ante timeout/error/desconexión del `SseEmitter`, se aborta `OllamaClient` al instante; luego se limpia el flag de interrupción (`Thread.interrupted()`) antes de persistir el estado `CANCELLED` en H2.
- **Streaming SSE sin buffering en Nginx dentro de Docker:** el buffering por defecto de Nginx retiene los fragmentos SSE hasta llenar el buffer. Configurar `proxy_buffering off`, `proxy_http_version 1.1` y `proxy_set_header Connection ""` en `frontend/nginx.conf` garantiza entrega token por token en contenedores.
- **Historial por paso sin N+1:** `GET /api/runs` devuelve el desglose por paso de cada corrida en exactamente 2 SELECT: las corridas y un único join sin parámetros sobre todos los pasos, sin columnas LOB, agrupado en memoria. Así se evitan tanto las N+1 consultas de detalle como un `IN` que crece con el historial.
- **Cascada con medianas honestas:** el frontend calcula la mediana de cada etapa solo con pasos `COMPLETED` previos del mismo pipeline, emparejados por paso y agente; una etapa sin muestras no muestra barra fantasma en lugar de inventar un número.
- **Conectividad contenedor → Ollama del host:** `Config.load()` incorpora sobreescritura opcional por variables de entorno (`OLLAMA_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_SECONDS`) combinada con `host.docker.internal:host-gateway` en `docker-compose.yml`, sin afectar el desarrollo local ni los tests determinísticos.

---

## Tests

```bash
# Backend — 72 tests JUnit 5 unitarios + integración Spring Boot MockMvc/H2
mvn -f backend/pom.xml test

# Frontend — 230 tests Vitest unitarios y de comportamiento (streaming, cancelación, navegación, historial, Observatorio, errores), luego build de producción
pnpm --dir frontend test --watch=false
pnpm --dir frontend build
```

GitHub Actions (`.github/workflows/ci.yml`) corre los tests del backend y los tests + build del frontend en cada push y pull request.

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
8. Páginas con un trabajo cada una, barra superior solo de navegación, paleta semántica apagada y el Observatorio, con un seed de desarrollo de corridas de muestra.

Nació como una app de escritorio Swing; el mismo núcleo hexagonal hoy impulsa la UI web, la UI Swing y la CLI. La UI Swing es heredada y no incluye las funciones nuevas de la consola.

---

## Autor

**Chiara Madera**
