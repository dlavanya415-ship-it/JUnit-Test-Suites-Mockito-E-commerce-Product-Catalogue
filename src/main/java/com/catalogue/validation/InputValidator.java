package com.catalogue.validation;

import com.catalogue.config.CatalogueProperties;
import com.catalogue.domain.CatalogueSearchCriteria;
import com.catalogue.domain.SortDirection;
import com.catalogue.domain.SortField;
import com.catalogue.exception.InvalidPaginationBoundsException;
import com.catalogue.exception.InvalidSearchInputException;

import java.math.BigDecimal;
import java.util.Objects;

public final class InputValidator {
    private static final int MAX_CATEGORY_LENGTH = 64;
    private final CatalogueProperties properties;

    public InputValidator(CatalogueProperties properties) {
        this.properties = Objects.requireNonNull(properties, "properties must not be null");
    }

    public ValidatedCriteria validate(CatalogueSearchCriteria criteria) {
        if (criteria == null) {
            throw new InvalidSearchInputException("Search criteria must not be null");
        }

        String normalizedQuery = validateTextField(
                criteria.query(),
                "Search query",
                properties.maxQueryLength()
        );
        String normalizedCategory = validateTextField(
                criteria.category(),
                "Category filter",
                MAX_CATEGORY_LENGTH
        );

        int page = criteria.page();
        if (page < 0 || page > properties.maxPageIndex()) {
            throw new InvalidPaginationBoundsException(
                    "Page index must be between 0 and " + properties.maxPageIndex()
            );
        }

        int pageSize = criteria.pageSize() == null
                ? properties.defaultPageSize()
                : criteria.pageSize();

        if (pageSize < 1 || pageSize > properties.maxPageSize()) {
            throw new InvalidPaginationBoundsException(
                    "Page size must be between 1 and " + properties.maxPageSize()
            );
        }

        BigDecimal minPrice = criteria.minPrice();
        BigDecimal maxPrice = criteria.maxPrice();
        if (minPrice != null && minPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new InvalidPaginationBoundsException("Minimum price must not be negative");
        }
        if (maxPrice != null && maxPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new InvalidPaginationBoundsException("Maximum price must not be negative");
        }
        if (minPrice != null && maxPrice != null && minPrice.compareTo(maxPrice) > 0) {
            throw new InvalidPaginationBoundsException("Minimum price must not exceed maximum price");
        }

        SortField sortField = criteria.sortField() == null ? SortField.NAME : criteria.sortField();
        SortDirection sortDirection = criteria.sortDirection() == null ? SortDirection.ASC : criteria.sortDirection();

        return new ValidatedCriteria(
                normalizedQuery,
                normalizedCategory,
                minPrice,
                maxPrice,
                criteria.inStockOnly(),
                sortField,
                sortDirection,
                page,
                pageSize
        );
    }

    public static String validateTextField(String raw, String fieldLabel, int maxLength) {
        if (raw == null) {
            return "";
        }
        for (int i = 0; i < raw.length(); i++) {
            char ch = raw.charAt(i);
            if (ch == '<' || ch == '>') {
                throw new InvalidSearchInputException(fieldLabel + " contains disallowed angle bracket characters");
            }
            if (ch == '\r' || ch == '\n') {
                throw new InvalidSearchInputException(fieldLabel + " contains disallowed line break characters");
            }
            if (Character.isISOControl(ch)) {
                throw new InvalidSearchInputException(fieldLabel + " contains disallowed control characters");
            }
        }
        String trimmed = raw.trim();
        if (trimmed.length() > maxLength) {
            throw new InvalidSearchInputException(
                    fieldLabel + " exceeds maximum length of " + maxLength + " characters"
            );
        }
        return trimmed;
    }

    public static String sanitizeForLog(String raw) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        StringBuilder safe = new StringBuilder(raw.length());
        for (int i = 0; i < raw.length(); i++) {
            char ch = raw.charAt(i);
            if (ch == '<' || ch == '>' || ch == '\r' || ch == '\n' || Character.isISOControl(ch)) {
                safe.append('_');
            } else {
                safe.append(ch);
            }
        }
        return safe.toString();
    }

    public record ValidatedCriteria(
            String query,
            String category,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            boolean inStockOnly,
            SortField sortField,
            SortDirection sortDirection,
            int page,
            int pageSize
    ) {
    }
}
