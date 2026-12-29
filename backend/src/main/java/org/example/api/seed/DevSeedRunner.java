package org.example.api.seed;

import org.example.api.persistence.PipelineRunEntity;
import org.example.api.persistence.PipelineRunRepository;
import org.example.api.persistence.StepRunEntity;
import org.example.pipeline.ExecutionStatus;
import org.example.pipeline.PipelineDefinition;
import org.example.pipeline.PipelineRegistry;
import org.example.pipeline.PipelineStep;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;

/**
 * Seed de desarrollo: inserta unas 60 ejecuciones deterministas (3 pipelines x 3 modelos, repartidas en
 * ~6 semanas) para diseñar y capturar el Observatorio sin tocar el historial real.
 *
 * <p>Solo existe con el perfil Spring {@code seed}, que además usa otra base H2
 * ({@code application-seed.properties}). Con el perfil por defecto y en la imagen Docker no se crea este bean.
 *
 * <p>Ejecutar:
 * {@code mvn -f backend/pom.xml spring-boot:run -Dspring-boot.run.profiles=seed}
 *
 * <p>Es idempotente: si ya hay ejecuciones con id {@code seed-*} no inserta nada.
 */
@Component
@Profile("seed")
public class DevSeedRunner implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DevSeedRunner.class);

    static final String ID_PREFIX = "seed-";
    static final int RUN_COUNT = 60;
    static final int SPAN_DAYS = 42;
    static final List<String> MODELS = List.of("qwen3:8b", "llama3.2:3b", "mistral:7b");

    /** Duración base (ms) por agente para un modelo de referencia; la revisión pesa más que la generación. */
    private static final Map<String, Long> BASE_MS = Map.of(
            "code-generator", 40_000L,
            "test-generator", 32_000L,
            "code-reviewer", 58_000L,
            "bug-diagnoser", 26_000L,
            "bug-fixer", 42_000L,
            "story-writer", 30_000L,
            "gherkin-writer", 24_000L);

    private static final Map<String, Double> SPEED = Map.of(
            "qwen3:8b", 1.0, "llama3.2:3b", 0.45, "mistral:7b", 0.72);
    private static final Map<String, Double> FAIL_P = Map.of(
            "qwen3:8b", 0.04, "llama3.2:3b", 0.12, "mistral:7b", 0.08);
    private static final Map<String, Double> CANCEL_P = Map.of(
            "qwen3:8b", 0.03, "llama3.2:3b", 0.05, "mistral:7b", 0.04);

    private static final List<String> ERRORS = List.of(
            "Timeout esperando respuesta del modelo",
            "Respuesta vacía del modelo",
            "Error de conexión con Ollama");

    private static final List<String> INPUTS = List.of(
            "Clase Java que valide direcciones de correo electrónico",
            "NullPointerException en OrderService.total() al procesar un pedido sin líneas",
            "Como cliente quiero recuperar mi contraseña por correo",
            "Servicio que calcule el IVA de una factura con descuentos",
            "Un carrito de la compra con límites de unidades por producto");

    private final PipelineRunRepository repository;
    private final String datasourceUrl;
    private final PipelineRegistry registry = PipelineRegistry.defaultRegistry();

    public DevSeedRunner(PipelineRunRepository repository, @Value("${spring.datasource.url}") String datasourceUrl) {
        this.repository = repository;
        this.datasourceUrl = datasourceUrl;
    }

    @Override
    public void run(String... args) {
        seed();
    }

    /** Inserta las ejecuciones de muestra si no existen y devuelve cuántas insertó. */
    public int seed() {
        boolean exists = repository.findAll().stream().anyMatch(r -> r.getId().startsWith(ID_PREFIX));
        int inserted = 0;
        if (!exists) {
            List<PipelineRunEntity> runs = build();
            repository.saveAll(runs);
            inserted = runs.size();
        }
        log.info("DevSeedRunner: {} ejecuciones insertadas (base de datos: {})", inserted, datasourceUrl);
        return inserted;
    }

    private List<PipelineRunEntity> build() {
        Random rnd = new Random(42L);
        List<PipelineDefinition> pipelines = registry.all();
        Instant end = Instant.now().minus(1, ChronoUnit.HOURS);
        Instant start = end.minus(Duration.ofDays(SPAN_DAYS));
        long stepMs = Duration.between(start, end).toMillis() / (RUN_COUNT - 1);
        List<PipelineRunEntity> out = new ArrayList<>();

        for (int i = 0; i < RUN_COUNT; i++) {
            PipelineDefinition pipeline = pipelines.get(i % pipelines.size());
            String model = MODELS.get((i / pipelines.size()) % MODELS.size());
            double progress = i / (double) (RUN_COUNT - 1);
            // Jitter < 1/3 del paso: el orden por createdAt es estrictamente creciente.
            Instant createdAt = start.plusMillis(i * stepMs + (long) (rnd.nextDouble() * stepMs / 3));
            if (i == RUN_COUNT - 1) {
                createdAt = end;
            }
            // qwen3:8b mejora con el tiempo (de 1.3x a 0.8x de su duración base).
            double trend = model.equals("qwen3:8b") ? 1.3 - 0.5 * progress : 1.0;

            List<StepRunEntity> steps = new ArrayList<>();
            ExecutionStatus runStatus = ExecutionStatus.COMPLETED;
            String runError = null;
            long total = 0;
            for (int s = 0; s < pipeline.steps().size(); s++) {
                PipelineStep def = pipeline.steps().get(s);
                double noise = 0.75 + rnd.nextDouble() * 0.5;
                long duration = Math.max(1_000L,
                        Math.round(BASE_MS.get(def.agentId()) * SPEED.get(model) * trend * noise));
                double roll = rnd.nextDouble();
                ExecutionStatus status = ExecutionStatus.COMPLETED;
                String error = null;
                if (roll < FAIL_P.get(model)) {
                    status = ExecutionStatus.FAILED;
                    error = ERRORS.get(rnd.nextInt(ERRORS.size()));
                    duration = Math.max(1_000L, Math.round(duration * (0.2 + rnd.nextDouble() * 0.5)));
                } else if (roll < FAIL_P.get(model) + CANCEL_P.get(model)) {
                    status = ExecutionStatus.CANCELLED;
                    error = "Ejecución cancelada";
                    duration = Math.max(1_000L, Math.round(duration * (0.2 + rnd.nextDouble() * 0.6)));
                }
                String output = status == ExecutionStatus.COMPLETED ? "Salida de ejemplo (seed) de " + def.displayName() : "";
                steps.add(new StepRunEntity(s, def.stepId(), def.agentId(), def.displayName(), model,
                        output, duration, status, error));
                total += duration;
                if (status != ExecutionStatus.COMPLETED) {
                    runStatus = status;
                    runError = error;
                    break; // como el motor real: un paso fallido o cancelado termina la corrida
                }
            }

            PipelineRunEntity run = new PipelineRunEntity(
                    String.format("%s%03d", ID_PREFIX, i + 1),
                    pipeline.id(), pipeline.displayName(), INPUTS.get(rnd.nextInt(INPUTS.size())),
                    model, runStatus, total, runError, createdAt);
            steps.forEach(run::addStep);
            out.add(run);
        }
        return out;
    }
}
