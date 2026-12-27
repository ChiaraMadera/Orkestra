# Orkestra

Plataforma local de orquestación de **pipelines multi-agente** sobre modelos de [Ollama](https://ollama.com/), construida con **Java 21 + Spring Boot 3.3.5 + Angular 22**. Permite encadenar agentes especializados (*Generar código → Generar tests JUnit 5 → Code review*), observar cada etapa en streaming en tiempo real mediante **Server-Sent Events (SSE)**, cancelar ejecuciones en curso y consultar el historial persistido con métricas de latencia por paso.

> **Origen del proyecto:** nació en el **Taller de Agentes de IA** dictado por **Emilio Mayer** en la **Universidad Provincial de Córdoba (UPC)** a partir del [repositorio base del taller](https://github.com/EmilioM1983/taller-aplicaciones-con-ia), y evolucionó hacia una plataforma fullstack con arquitectura hexagonal, orquestación multi-agente, API REST/SSE, persistencia H2/JPA, frontend en Angular 22 y empaquetado Docker.

---

## Puesta en marcha rápida

### Requisitos previos
- **Ollama** en ejecución local con al menos un modelo descargado (por ejemplo `ollama pull llama3.2:3b`).

### Opción A — Con Docker Compose (un solo comando)

```bash
docker compose up --build
```

- Frontend Angular (Nginx + proxy SSE): `http://localhost:4200`
- Backend Spring Boot API: `http://localhost:8080`

> Si Ollama corre en otro host/puerto o querés usar otro modelo por defecto, podés pasar `OLLAMA_URL` y `OLLAMA_MODEL` como variables de entorno.

### Opción B — En local (desarrollo)

Requiere **JDK 21**, **Maven 3.9+**, **Node 22+** y **pnpm**.

1. **Levantar el backend Spring Boot (`:8080`):**
   ```bash
   mvn -f backend/pom.xml spring-boot:run
   ```
2. **Levantar el frontend Angular (`:4200` con proxy a `:8080`):**
   ```bash
   pnpm --dir frontend install
   pnpm --dir frontend start
   ```
3. **Verificación:** abrí `http://localhost:4200`, elegí uno de los ejemplos rápidos (por ejemplo *Clase Money inmutable*) y ejecutá el pipeline para ver avanzar las 3 etapas en vivo y quedar registradas en el historial.

> **Modos alternativos del núcleo Java:** la aplicación de escritorio Swing y el modo consola siguen funcionando sobre el mismo dominio puro:
> ```bash
> mvn -f backend/pom.xml exec:java
> mvn -f backend/pom.xml exec:java -Dexec.args="--console"
> ```

---

## Arquitectura

Orkestra aplica **Arquitectura Hexagonal (Puertos y Adaptadores)**: todo el núcleo de agentes, prompts, pipelines y cliente LLM vive en Java 21 puro, sin dependencias de Spring ni de Swing.

```text
           ┌───────────────────────┐   ┌──────────────┐   ┌──────────────┐
           │ Frontend Angular 22   │   │  AgentUI     │   │   Console    │
           │ (Standalone+Signals)  │   │  (Swing)     │   │  (--console) │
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
│   ├── Dockerfile
│   ├── pom.xml
│   └── src/
│       ├── main/java/org/example/
│       │   ├── agents/       # IAgent, AgentDefinition, AgentRegistry, PromptAgent
│       │   ├── pipeline/     # AgentPipelineExecutor, PipelineEvent (sealed), PipelineRegistry
│       │   ├── prompts/      # Prompts aislados (code-generator, test-generator, code-reviewer, translator)
│       │   ├── client/       # LlmClient (puerto), OllamaClient (streaming, retries, /api/tags)
│       │   ├── config/       # Config con validación estricta + overrides por env vars
│       │   ├── api/          # Adaptador Spring Boot: REST, SSE, CORS, JPA/H2
│       │   └── ui/           # Adaptadores heredados: AgentUI (Swing) y Console (CLI)
│       └── test/             # Tests unitarios (JUnit 5) e integración Spring Boot (MockMvc + H2)
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf            # Proxy /api/ con buffering desactivado para SSE en vivo
│   └── src/app/
│       ├── core/models/      # Contratos TypeScript espejando ApiDtos
│       ├── core/services/    # ApiService, SseStreamService (Fetch + AbortController), ThemeService
│       └── app.*             # Workbench oscuro por defecto, rail de pipeline, historial y a11y
└── docker-compose.yml
```

---

## API REST y Streaming SSE

| Método | Endpoint | Descripción |
|---|---|---|
| `GET` | `/api/agents` | Lista los agentes registrados (`code-generator`, `text-translator`, `test-generator`, `code-reviewer`) |
| `GET` | `/api/pipelines` | Lista los pipelines disponibles y sus pasos (`code-dev-pipeline`) |
| `GET` | `/api/models` | Consulta el modelo por defecto y los modelos instalados localmente en Ollama (`/api/tags`) |
| `POST` | `/api/pipelines/{id}/stream` | Ejecuta un pipeline encadenado emitiendo eventos SSE (`step_started`, `step_chunk`, `step_completed`, `pipeline_completed`, `run_saved`) |
| `POST` | `/api/agents/{id}/stream` | Ejecuta un agente individual vía SSE reutilizando el mismo motor y persistencia |
| `GET` | `/api/runs` | Devuelve el historial de ejecuciones ordenado por fecha descendente |
| `GET` | `/api/runs/{id}` | Devuelve el detalle completo de una ejecución con la salida y latencia de cada paso |

---

## Decisiones técnicas destacadas

| Área | Decisión |
|---|---|
| **Arquitectura Hexagonal** | El dominio (`agents`, `pipeline`, `client`) no importa anotaciones de Spring; el mismo core corre desde REST/SSE, Swing o CLI y se testea con dobles en memoria sin levantar Ollama. |
| **Java 21 moderno** | `sealed interface` + `record`s para `PipelineEvent`, y **Virtual Threads** (`Executors.newVirtualThreadPerTaskExecutor()`) para atender conexiones SSE sin bloquear hilos de plataforma. |
| **Cancelación real de streams** | Al cancelar en Angular, `AbortController` cierra el `fetch`; Spring Boot invoca `Future.cancel(true)` sobre el virtual thread para cortar inmediatamente la lectura HTTP hacia Ollama y registrar el estado `CANCELLED` en H2. |
| **Persistencia y métricas** | Spring Data JPA + H2 persisten cada corrida y sus pasos (`model`, `durationMs`, `status`, `output`, `errorMessage`) para inspección posterior. |
| **Frontend Angular 22** | Standalone Components + Signals + Zoneless, tema oscuro por defecto sin FOUC (`<meta name="color-scheme">` + `light-dark()`), accesibilidad WCAG AA (skip-link, landmarks, `<progress>`, `aria-live="polite"` acotado a hitos, regiones de código accesibles) y SEO básico. |
| **Configuración 12-Factor** | `Config` valida `application.properties` al inicio y permite sobreescritura por `OLLAMA_URL`, `OLLAMA_MODEL` y `OLLAMA_TIMEOUT_SECONDS` para contenedores y entornos CI. |

---

## Tests

### Backend (JUnit 5 + Spring Boot Test + H2 en memoria)
```bash
mvn -f backend/pom.xml test
```
Cubre configuración (incluyendo overrides por variables de entorno), cliente HTTP/streaming de Ollama, registro y ejecución de agentes, orquestador de pipelines (encadenamiento, fallos y cancelación), y tests de integración end-to-end de la API REST/SSE/H2.

### Frontend (Vitest + Angular Testing)
```bash
pnpm --dir frontend test --watch=false
pnpm --dir frontend build
```
Cubre el parser de eventos SSE fragmentados y la inicialización/interacción del workbench.

---

## Evolución desde el taller base

A partir del proyecto inicial del **Taller de Agentes de IA (UPC — Emilio Mayer)**, se construyó de manera independiente:
1. Refactorización hacia arquitectura desacoplada (`AgentRegistry`, `PromptAgent`, `LlmClient`, streaming real, cancelación, reintentos y suite de tests).
2. Motor puro de pipelines multi-agente (`org.example.pipeline`) con nuevos agentes de generación de tests JUnit 5 y code review.
3. Migración a plataforma Fullstack: API REST + SSE en Spring Boot 3.3.5 con Virtual Threads y persistencia H2/JPA.
4. Frontend moderno en Angular 22 con diseño *Studio Obsidian* en modo oscuro por defecto, accesibilidad WCAG AA, rail interactivo de pipeline e historial navegable.
5. Reorganización en monorepo (`backend/` + `frontend/`) y empaquetado listo para ejecutar con `docker compose`.

---

## Autor

**Chiara Madera**
