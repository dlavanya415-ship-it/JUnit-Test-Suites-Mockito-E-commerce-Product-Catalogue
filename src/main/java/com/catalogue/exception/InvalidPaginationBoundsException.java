package com.catalogue.exception;

public final class InvalidPaginationBoundsException extends CatalogueException {
    private static final long serialVersionUID = 1L;

    public InvalidPaginationBoundsException(String safeMessage) {
        super("INVALID_PAGINATION_BOUNDS", safeMessage);
    }
}
