package com.catalogue.exception;

public final class InvalidSearchInputException extends CatalogueException {
    private static final long serialVersionUID = 1L;

    public InvalidSearchInputException(String safeMessage) {
        super("INVALID_SEARCH_INPUT", safeMessage);
    }
}
