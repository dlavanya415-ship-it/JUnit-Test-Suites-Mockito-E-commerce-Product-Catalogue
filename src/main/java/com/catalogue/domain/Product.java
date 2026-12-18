package com.catalogue.domain;

import java.math.BigDecimal;
import java.util.Objects;

public record Product(
        String id,
        String sku,
        String name,
        String category,
        BigDecimal price,
        int stockQuantity,
        double rating,
        boolean active
) {
    public Product {
        Objects.requireNonNull(id, "id must not be null");
        Objects.requireNonNull(sku, "sku must not be null");
        Objects.requireNonNull(name, "name must not be null");
        Objects.requireNonNull(category, "category must not be null");
        Objects.requireNonNull(price, "price must not be null");
    }
}
