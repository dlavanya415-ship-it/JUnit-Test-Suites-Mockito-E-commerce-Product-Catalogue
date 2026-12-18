package com.catalogue.domain;

import java.math.BigDecimal;

public record CatalogueSearchCriteria(
        String query,
        String category,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        boolean inStockOnly,
        SortField sortField,
        SortDirection sortDirection,
        int page,
        Integer pageSize
) {
    public static CatalogueSearchCriteria of(
            String query,
            String category,
            int page,
            Integer pageSize
    ) {
        return new CatalogueSearchCriteria(
                query,
                category,
                null,
                null,
                false,
                SortField.NAME,
                SortDirection.ASC,
                page,
                pageSize
        );
    }
}
