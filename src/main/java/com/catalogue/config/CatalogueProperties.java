package com.catalogue.config;

import com.catalogue.exception.ConfigurationException;

public record CatalogueProperties(
        String appName,
        int serverPort,
        int recordCount,
        int defaultPageSize,
        int maxPageSize,
        int maxQueryLength,
        int maxPageIndex
) {
    public CatalogueProperties {
        if (appName == null || appName.isBlank()) {
            throw new ConfigurationException("Application name must not be blank");
        }
        if (serverPort < 1 || serverPort > 65535) {
            throw new ConfigurationException("Server port must be between 1 and 65535");
        }
        if (recordCount < 0 || recordCount > 1_000_000) {
            throw new ConfigurationException("Record count must be between 0 and 1,000,000");
        }
        if (defaultPageSize < 1 || maxPageSize < 1 || defaultPageSize > maxPageSize) {
            throw new ConfigurationException("Invalid pagination size configuration");
        }
        if (maxQueryLength < 1 || maxQueryLength > 1000) {
            throw new ConfigurationException("Max query length must be between 1 and 1000");
        }
        if (maxPageIndex < 0) {
            throw new ConfigurationException("Max page index must be non-negative");
        }
    }

    public static CatalogueProperties defaults() {
        return new CatalogueProperties(
                "Product Catalogue Service",
                8080,
                20_000,
                20,
                100,
                100,
                10_000
        );
    }
}
