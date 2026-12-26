package org.example.pipeline;

/**
 * Estado final de un paso o de una ejecución completa de pipeline.
 */
public enum ExecutionStatus {
    COMPLETED,
    FAILED,
    CANCELLED
}
