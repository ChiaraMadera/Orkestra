package org.example.api.seed;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import java.io.InputStream;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Garantiza que el perfil {@code seed} nunca apunta a la base de datos real. */
class SeedPropertiesTest {

    private static Properties load(String name) throws Exception {
        Properties props = new Properties();
        try (InputStream in = new ClassPathResource(name).getInputStream()) {
            props.load(in);
        }
        return props;
    }

    @Test
    void seedProfileUsesADifferentDatabaseFileThanDefault() throws Exception {
        String defaultUrl = load("application.properties").getProperty("spring.datasource.url");
        String seedUrl = load("application-seed.properties").getProperty("spring.datasource.url");
        assertNotNull(defaultUrl);
        assertNotNull(seedUrl);
        assertNotEquals(defaultUrl, seedUrl);
        String defaultFile = defaultUrl.split(";")[0];
        String seedFile = seedUrl.split(";")[0];
        assertNotEquals(defaultFile, seedFile);
        assertTrue(seedFile.startsWith("jdbc:h2:file:"), seedFile);
        assertFalse(seedUrl.contains("agentes-ia"), seedUrl);
    }
}
