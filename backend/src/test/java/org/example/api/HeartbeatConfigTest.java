package org.example.api;

import org.example.api.web.PipelineExecutionController;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A non-positive heartbeat interval must fail at startup, not make every stream request answer 500. */
class HeartbeatConfigTest {

    @Test
    void rejectsNonPositiveHeartbeatInterval() {
        for (long invalid : new long[] {0, -5}) {
            IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                    () -> new PipelineExecutionController(null, null, null, null, null, null, invalid));
            assertTrue(ex.getMessage().contains("app.sse.heartbeat-seconds"), ex.getMessage());
        }
    }
}
