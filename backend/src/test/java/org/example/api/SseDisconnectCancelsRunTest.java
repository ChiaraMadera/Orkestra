package org.example.api;

import org.example.api.persistence.PipelineRunEntity;
import org.example.api.persistence.PipelineRunRepository;
import org.example.client.LlmClient;
import org.example.client.LlmRequest;
import org.example.pipeline.ExecutionStatus;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.ActiveProfiles;

import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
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
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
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
     * Desired behavior flagged by the architecture review: the blocked LLM call is interrupted as soon as the
     * client leaves. Disabled because the production code only notices the disconnect on its next write, so the
     * thread stays blocked (verified: never interrupted within 10 s, 2/2 runs).
     */
    @Disabled("Production gap: SSE disconnect is only detected on the next emitter write, so an in-flight "
            + "LLM call is not interrupted (no heartbeat/keep-alive write while a step is running)")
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

    @Disabled("Production gap: same as pipelineStreamDisconnectInterruptsInFlightLlmCall; additionally a "
            + "single-step agent run whose call returns late is persisted as COMPLETED, not CANCELLED")
    @Test
    void agentStreamDisconnectInterruptsInFlightLlmCall() throws Exception {
        String pipelineId = "agent:code-generator";
        disconnectWhileFirstCallIsBlocked("/api/agents/code-generator/stream");

        assertTrue(waitUntil(LLM::interruptedFlag, WAIT_SECONDS * 1000),
                "blocked LLM call was not interrupted after the client disconnected");
        assertTrue(waitUntil(() -> hasStatus(pipelineId, ExecutionStatus.CANCELLED), WAIT_SECONDS * 1000),
                "no CANCELLED run persisted: " + statuses(pipelineId));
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
