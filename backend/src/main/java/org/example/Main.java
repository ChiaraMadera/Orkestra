package org.example;

import org.example.agents.AgentRegistry;
import org.example.client.OllamaClient;
import org.example.config.Config;
import org.example.config.ConfigException;
import org.example.ui.Console;

/**
 * Punto de entrada de la interfaz de texto y raíz de composición: arma la configuración y el
 * cliente una sola vez y los inyecta en la consola.
 *
 * <p>La interfaz principal es la web ({@code org.example.api.ApiApplication}); esta consola
 * ofrece los agentes sueltos. El argumento histórico {@code --console} se acepta y se ignora.
 */
public class Main {

    public static void main(String[] args) {
        final Config config;
        try {
            config = Config.load();
        } catch (ConfigException e) {
            System.err.println("Configuración inválida: " + e.getMessage());
            System.exit(1);
            return;
        }

        AgentRegistry registry = AgentRegistry.defaultRegistry();
        try (OllamaClient client = new OllamaClient(config)) {
            new Console(client, registry).menu();
        }
    }
}
