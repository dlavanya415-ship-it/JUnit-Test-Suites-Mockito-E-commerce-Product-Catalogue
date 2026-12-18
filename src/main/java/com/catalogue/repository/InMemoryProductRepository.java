package com.catalogue.repository;

import com.catalogue.domain.Product;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

public final class InMemoryProductRepository implements ProductRepository {
    private final List<Product> products;
    private final Map<String, Product> indexById;

    public InMemoryProductRepository(List<Product> products) {
        this.products = List.copyOf(products);
        this.indexById = this.products.stream()
                .collect(Collectors.toUnmodifiableMap(Product::id, Function.identity(), (a, b) -> a));
    }

    public static InMemoryProductRepository withGeneratedRecords(int count) {
        return new InMemoryProductRepository(ProductFixtureGenerator.generate(count));
    }

    @Override
    public List<Product> findAll() {
        return products;
    }

    @Override
    public Optional<Product> findById(String id) {
        if (id == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(indexById.get(id));
    }

    @Override
    public long count() {
        return products.size();
    }
}
