package com.catalogue.domain;

import java.util.List;

public record PagedResult<T>(
        List<T> items,
        int page,
        int pageSize,
        long totalItems,
        int totalPages,
        boolean hasNext,
        boolean hasPrevious,
        long durationNanos
) {
    public double durationMillis() {
        return durationNanos / 1_000_000.0;
    }
}
