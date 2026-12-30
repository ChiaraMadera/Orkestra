package org.example.api;

import org.example.api.persistence.PipelineRunEntity;
import org.example.api.persistence.PipelineRunRepository;
import org.example.client.LlmClient;
import org.example.client.LlmRequest;
import org.example.pipeline.ExecutionStatus;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.ActiveProfiles;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * HTTP-level characterization test: when a real client drops the connection in the middle of an SSE stream,
 * the server must cancel the running task instead of letting the LLM calls run to completion.
 * MockMvc cannot simulate a socket close, so this uses a real server and the JDK HttpClient.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "app.sse.heartbeat-seconds=1")
@ActiveProfiles("test")
class SseDisconnectCancelsRunTest {

    private static final long WAIT_SECONDS = 10;

    /** Blocking LLM double shared with the test through static state (the bean is created by Spring). */
    static final class BlockingLlm implements LlmClient {
        final AtomicInteger calls = new AtomicInteger();
        final AtomicBoolean interrupted = new AtomicBoolean();
        volatile CountDownLatch firstCallStarted = new CountDownLatch(1);
        volatile CountDownLatch release = new CountDownLatch(1);

        boolean interruptedFlag() {
            return interrupted.get();
        }

        void reset() {
            calls.set(0);
            interrupted.set(false);
            firstCallStarted = new CountDownLatch(1);
            release = new CountDownLatch(1);
        }

        @Override
        public String generate(String prompt) {
            return "stub-response";
        }

        @Override
        public String generateStreaming(LlmRequest request, Consumer<String> onChunk) {
            calls.incrementAndGet();
            firstCallStarted.countDown();
            try {
                // Bounded block: simulates a slow model call that is still running when the client leaves.
                release.await(12, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                interrupted.set(true);
                Thread.currentThread().interrupt();
            }
            return "late-response";
        }

        @Override
        public String defaultModel() {
            return "llama3.2:3b";
        }

        @Override
        public List<String> listModels() {
            return List.of("llama3.2:3b");
        }
    }

    static final BlockingLlm LLM = new BlockingLlm();

    @TestConfiguration
    static class BlockingLlmConfig {
        @Bean
        @Primary
        LlmClient blockingLlmClient() {
            return LLM;
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private PipelineRunRepository runRepository;

    private List<String> preExistingRunIds;

    @BeforeEach
    void setUp() {
        preExistingRunIds = runRepository.findAll().stream().map(PipelineRunEntity::getId).toList();
        LLM.reset();
    }

    @AfterEach
    void tearDown() {
        LLM.release.countDown();
        // Let the worker finish and persist its (possibly late) result, then remove only the rows we created
        // so the next test starts from a clean state.
        waitUntil(() -> runRepository.count() > preExistingRunIds.size(), 5_000);
        runRepository.findAll().stream()
                .map(PipelineRunEntity::getId)
                .filter(id -> !preExistingRunIds.contains(id))
                .forEach(runRepository::deleteById);
    }

    /**
     * What actually protects the run today: the server only notices the dead socket on its next write, which
     * happens once the in-flight LLM call returns. After that the pipeline stops, the next step never starts and
     * the run is persisted as CANCELLED.
     */
    @Test
    void pipelineStreamDisconnectStopsBeforeNextStepAndPersistsCancelled() throws Exception {
        String pipelineId = "code-dev-pipeline";
        disconnectWhileFirstCallIsBlocked("/api/pipelines/" + pipelineId + "/stream");

        // The in-flight call finishes (as a real model eventually would); the server must not continue afterwards.
        LLM.release.countDown();

        assertTrue(waitUntil(() -> hasStatus(pipelineId, ExecutionStatus.CANCELLED), WAIT_SECONDS * 1000),
                "no CANCELLED run persisted for " + pipelineId + ": " + statuses(pipelineId));
        assertEquals(1, LLM.calls.get(), "the second pipeline step must never start after the disconnect");
        assertEquals(List.of(ExecutionStatus.CANCELLED), statuses(pipelineId));
    }

    /**
     * The blocked LLM call is interrupted shortly after the client leaves: the SSE heartbeat (1 s here) fails to
     * write to the dead socket and cancels the run.
     */
    @Test
    void pipelineStreamDisconnectInterruptsInFlightLlmCall() throws Exception {
        String pipelineId = "code-dev-pipeline";
        disconnectWhileFirstCallIsBlocked("/api/pipelines/" + pipelineId + "/stream");

        assertTrue(waitUntil(LLM::interruptedFlag, WAIT_SECONDS * 1000),
                "blocked LLM call was not interrupted after the client disconnected");
        assertTrue(waitUntil(() -> hasStatus(pipelineId, ExecutionStatus.CANCELLED), WAIT_SECONDS * 1000),
                "no CANCELLED run persisted: " + statuses(pipelineId));
        assertEquals(1, LLM.calls.get());
    }

    @Test
    void agentStreamDisconnectInterruptsInFlightLlmCall() throws Exception {
        String pipelineId = "agent:code-generator";
        disconnectWhileFirstCallIsBlocked("/api/agents/code-generator/stream");

        assertTrue(waitUntil(LLM::interruptedFlag, WAIT_SECONDS * 1000),
                "blocked LLM call was not interrupted after the client disconnected");
        assertTrue(waitUntil(() -> hasStatus(pipelineId, ExecutionStatus.CANCELLED), WAIT_SECONDS * 1000),
                "no CANCELLED run persisted: " + statuses(pipelineId));
    }

    /**
     * A connected client of a slow run receives keep-alive comments while the step is blocked, and the real
     * events plus run_saved still arrive unchanged.
     */
    @Test
    void connectedClientReceivesKeepAliveCommentsAndAllRealEvents() throws Exception {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/agents/code-generator/stream"))
                .timeout(Duration.ofSeconds(30))
                .header("Content-Type", "application/json")
                .header("Accept", "text/event-stream")
                .POST(HttpRequest.BodyPublishers.ofString("{\"input\":\"hello\"}"))
                .build();
        HttpResponse<InputStream> response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
        assertEquals(200, response.statusCode());

        CompletableFuture<List<String>> lines = CompletableFuture.supplyAsync(() -> {
            List<String> read = new ArrayList<>();
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(response.body(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    read.add(line);
                    if (line.startsWith(":") && line.contains("keep-alive")) {
                        LLM.release.countDown(); // the step was still blocked when the heartbeat arrived
                    }
                }
            } catch (java.io.IOException e) {
                read.add("IO error: " + e);
            }
            return read;
        });
        List<String> received = lines.get(WAIT_SECONDS, TimeUnit.SECONDS);

        assertTrue(received.stream().anyMatch(l -> l.startsWith(":") && l.contains("keep-alive")),
                "no keep-alive comment received: " + received);
        assertTrue(received.contains("event:step_started"), "missing step_started: " + received);
        assertTrue(received.contains("event:step_completed"), "missing step_completed: " + received);
        assertTrue(received.contains("event:pipeline_completed"), "missing pipeline_completed: " + received);
        assertTrue(received.contains("event:run_saved"), "missing run_saved: " + received);
        assertTrue(waitUntil(() -> hasStatus("agent:code-generator", ExecutionStatus.COMPLETED), WAIT_SECONDS * 1000),
                "run not persisted as COMPLETED: " + statuses("agent:code-generator"));
    }

    private void disconnectWhileFirstCallIsBlocked(String path) throws Exception {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .timeout(Duration.ofSeconds(30))
                .header("Content-Type", "application/json")
                .header("Accept", "text/event-stream")
                .POST(HttpRequest.BodyPublishers.ofString("{\"input\":\"hello\"}"))
                .build();

        HttpResponse<InputStream> response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
        assertEquals(200, response.statusCode());
        assertTrue(LLM.firstCallStarted.await(WAIT_SECONDS, TimeUnit.SECONDS), "first LLM call never started");

        // Abrupt disconnect while the first step is still blocked inside the LLM call.
        response.body().close();
    }

    private boolean hasStatus(String pipelineId, ExecutionStatus status) {
        return statuses(pipelineId).contains(status);
    }

    private List<ExecutionStatus> statuses(String pipelineId) {
        return runs(pipelineId).stream().map(PipelineRunEntity::getStatus).toList();
    }

    private List<PipelineRunEntity> runs(String pipelineId) {
        return runRepository.findAll().stream()
                .filter(r -> !preExistingRunIds.contains(r.getId()))
                .filter(r -> pipelineId.equals(r.getPipelineId()))
                .toList();
    }

    /** Bounded polling loop (no sleeps above 50 ms). */
    private static boolean waitUntil(BooleanSupplier condition, long timeoutMs) {
        long deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(timeoutMs);
        while (System.nanoTime() < deadline) {
            if (condition.getAsBoolean()) {
                return true;
            }
            try {
                Thread.sleep(50);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
        return condition.getAsBoolean();
    }
}
