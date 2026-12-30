package org.example;

import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

import static com.tngtech.archunit.core.domain.JavaClass.Predicates.resideInAnyPackage;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

/**
 * Guards the hexagonal boundary (ADR 0001): the core must not know the adapters or the framework.
 */
@AnalyzeClasses(packages = "org.example", importOptions = com.tngtech.archunit.core.importer.ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

    @ArchTest
    static final ArchRule coreDoesNotDependOnAdapters = noClasses()
            .that().resideInAnyPackage("org.example.pipeline..", "org.example.agents..", "org.example.prompts..")
            .should().dependOnClassesThat(resideInAnyPackage("org.example.api..", "org.example.ui.."))
            .because("the pipeline core is shared by the REST API and the console");

    @ArchTest
    static final ArchRule coreIsFrameworkFree = noClasses()
            .that().resideInAnyPackage("org.example.pipeline..", "org.example.agents..", "org.example.prompts..")
            .should().dependOnClassesThat(resideInAnyPackage("org.springframework..", "jakarta.persistence.."))
            .because("the core is unit-tested without Spring (ADR 0001)");

    @ArchTest
    static final ArchRule llmClientPortDoesNotDependOnTheCore = noClasses()
            .that().resideInAnyPackage("org.example.client..", "org.example.config..", "org.example.dtos..")
            .should().dependOnClassesThat(resideInAnyPackage(
                    "org.example.api..", "org.example.ui..", "org.example.pipeline..", "org.example.agents.."))
            .because("the LLM client is the outbound port and must stay a leaf");

    @ArchTest
    static final ArchRule consoleDoesNotDependOnTheRestApi = noClasses()
            .that().resideInAPackage("org.example.ui..")
            .should().dependOnClassesThat(resideInAnyPackage("org.example.api..", "org.springframework.."))
            .because("the console is an independent adapter");
}
