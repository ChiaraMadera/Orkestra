package org.example.config;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.InputStream;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

/**
 * The shipped defaults must not expose the H2 web console (user {@code sa}, empty password);
 * it is opt-in through the {@code dev} Spring profile.
 */
class H2ConsoleDefaultsTest {

    @Test
    void defaultProfileKeepsTheH2ConsoleOff() throws IOException {
        assertEquals("false", load("/application.properties").getProperty("spring.h2.console.enabled"));
    }

    @Test
    void devProfileEnablesTheH2Console() throws IOException {
        assertEquals("true", load("/application-dev.properties").getProperty("spring.h2.console.enabled"));
    }

    private static Properties load(String resource) throws IOException {
        try (InputStream in = H2ConsoleDefaultsTest.class.getResourceAsStream(resource)) {
            assertNotNull(in, resource + " must be on the classpath");
            Properties properties = new Properties();
            properties.load(in);
            return properties;
        }
    }
}
