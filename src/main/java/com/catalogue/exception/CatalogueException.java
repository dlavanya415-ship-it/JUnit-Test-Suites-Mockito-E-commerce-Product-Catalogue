package com.catalogue.exception;

public abstract class CatalogueException extends RuntimeException {
    private static final long serialVersionUID = 1L;
    private final String errorCode;

    protected CatalogueException(String errorCode, String safeMessage) {
        super(safeMessage);
        this.errorCode = errorCode;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
