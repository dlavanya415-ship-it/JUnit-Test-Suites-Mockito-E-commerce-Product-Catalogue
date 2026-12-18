package com.catalogue.exception;

public final class ConfigurationException extends CatalogueException {
    private static final long serialVersionUID = 1L;

    public ConfigurationException(String safeMessage) {
        super("CONFIGURATION_ERROR", safeMessage);
    }
}
