package com.catalogue.config;

import com.catalogue.exception.ConfigurationException;
import org.yaml.snakeyaml.Yaml;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class ConfigLoader {
    private static final Pattern PLACEHOLDER_PATTERN = Pattern.compile("^\\$\\{([A-Z0-9_]+):(.*)\\}$");

    private ConfigLoader() {
    }

    public static CatalogueProperties load() {
        return load(System::getenv, ConfigLoader.class.getResourceAsStream("/application.yml"));
    }

    public static CatalogueProperties load(Function<String, String> envProvider) {
        String externalConfigPath = envProvider.apply("CONFIG_FILE");
        if (externalConfigPath != null && !externalConfigPath.isBlank()) {
            Path path = Path.of(externalConfigPath);
            if (!Files.isRegularFile(path)) {
                throw new ConfigurationException("External configuration file is missing or unreadable");
            }
            try (InputStream stream = Files.newInputStream(path)) {
                return load(envProvider, stream);
            } catch (IOException ex) {
                throw new ConfigurationException("Failed to read external configuration file");
            }
        }
        try (InputStream stream = ConfigLoader.class.getResourceAsStream("/application.yml")) {
            return load(envProvider, stream);
        } catch (IOException ex) {
            throw new ConfigurationException("Failed to close configuration stream");
        }
    }

    @SuppressWarnings("unchecked")
    static CatalogueProperties load(Function<String, String> envProvider, InputStream yamlStream) {
        if (yamlStream == null) {
            throw new ConfigurationException("Configuration resource application.yml not found");
        }
        Yaml yaml = new Yaml();
        Object loaded = yaml.load(yamlStream);
        if (!(loaded instanceof Map<?, ?> root)) {
            throw new ConfigurationException("Configuration root must be a YAML map");
        }

        Map<String, Object> appSection = asSection(root, "app");
        Map<String, Object> serverSection = asSection(root, "server");
        Map<String, Object> catalogueSection = asSection(root, "catalogue");

        String appName = resolveString(appSection.get("name"), envProvider, "APP_NAME", "Product Catalogue Service");
        int serverPort = resolveInt(serverSection.get("port"), envProvider, "SERVER_PORT", 8080);
        int recordCount = resolveInt(catalogueSection.get("recordCount"), envProvider, "CATALOGUE_RECORD_COUNT", 20_000);
        int defaultPageSize = resolveInt(catalogueSection.get("defaultPageSize"), envProvider, "CATALOGUE_DEFAULT_PAGE_SIZE", 20);
        int maxPageSize = resolveInt(catalogueSection.get("maxPageSize"), envProvider, "CATALOGUE_MAX_PAGE_SIZE", 100);
        int maxQueryLength = resolveInt(catalogueSection.get("maxQueryLength"), envProvider, "CATALOGUE_MAX_QUERY_LENGTH", 100);
        int maxPageIndex = resolveInt(catalogueSection.get("maxPageIndex"), envProvider, "CATALOGUE_MAX_PAGE_INDEX", 10_000);

        return new CatalogueProperties(
                appName,
                serverPort,
                recordCount,
                defaultPageSize,
                maxPageSize,
                maxQueryLength,
                maxPageIndex
        );
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asSection(Map<?, ?> root, String key) {
        Object value = root.get(key);
        if (value instanceof Map<?, ?> map) {
            return (Map<String, Object>) map;
        }
        return Map.of();
    }

    private static String resolveString(
            Object rawValue,
            Function<String, String> envProvider,
            String envKey,
            String fallback
    ) {
        String envOverride = envProvider.apply(envKey);
        if (envOverride != null && !envOverride.isBlank()) {
            return envOverride.trim();
        }
        if (rawValue == null) {
            return fallback;
        }
        String text = String.valueOf(rawValue).trim();
        Matcher matcher = PLACEHOLDER_PATTERN.matcher(text);
        if (matcher.matches()) {
            String key = matcher.group(1);
            String defaultVal = matcher.group(2);
            String fromEnv = envProvider.apply(key);
            return (fromEnv != null && !fromEnv.isBlank()) ? fromEnv.trim() : defaultVal;
        }
        return text.isEmpty() ? fallback : text;
    }

    private static int resolveInt(
            Object rawValue,
            Function<String, String> envProvider,
            String envKey,
            int fallback
    ) {
        String resolved = resolveString(rawValue, envProvider, envKey, String.valueOf(fallback));
        try {
            return Integer.parseInt(resolved);
        } catch (NumberFormatException ex) {
            throw new ConfigurationException("Invalid integer setting for " + envKey);
        }
    }
}
