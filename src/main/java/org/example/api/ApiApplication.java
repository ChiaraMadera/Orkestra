package org.example.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Punto de entrada HTTP (Spring Boot) que expone el núcleo de agentes y pipelines
 * mediante API REST + Server-Sent Events (SSE) con persistencia de historial.
 */
@SpringBootApplication
public class ApiApplication {

    public static void main(String[] args) {
        SpringApplication.run(ApiApplication.class, args);
    }
}
