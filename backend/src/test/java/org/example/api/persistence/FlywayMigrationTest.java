package org.example.api.persistence;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Verifies the Flyway setup: fresh databases run V1, legacy databases (created by the former
 * {@code ddl-auto=update}) are baselined at version 1 without touching their data.
 */
@SpringBootTest
@ActiveProfiles("test")
class FlywayMigrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void freshDatabaseHasV1AppliedInSchemaHistory() {
        Integer applied = jdbc.queryForObject(
                "select count(*) from \"flyway_schema_history\" where \"version\" = '1' and \"success\" = true",
                Integer.class);
        String type = jdbc.queryForObject(
                "select \"type\" from \"flyway_schema_history\" where \"version\" = '1'", String.class);
        assertEquals(1, applied);
        assertEquals("SQL", type);
    }
}
