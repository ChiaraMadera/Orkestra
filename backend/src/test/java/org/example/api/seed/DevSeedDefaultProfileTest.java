package org.example.api.seed;

import org.example.api.persistence.PipelineRunRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.ActiveProfiles;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Sin el perfil {@code seed} no existe el bean del seed y el historial queda vacío. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:seed-default-empty;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
class DevSeedDefaultProfileTest {

    @Autowired
    ApplicationContext context;

    @Autowired
    PipelineRunRepository repository;

    @Test
    void defaultContextHasNoSeedBeanAndEmptyHistory() {
        assertTrue(context.getBeansOfType(DevSeedRunner.class).isEmpty());
        assertEquals(0, repository.count());
    }
}
