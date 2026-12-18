package com.catalogue.service;

import com.catalogue.config.CatalogueProperties;
import com.catalogue.domain.CatalogueSearchCriteria;
import com.catalogue.domain.PagedResult;
import com.catalogue.domain.Product;
import com.catalogue.domain.SortDirection;
import com.catalogue.domain.SortField;
import com.catalogue.validation.InputValidator;
import com.catalogue.validation.InputValidator.ValidatedCriteria;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

public class ProductCatalogueService {
    private final ProductRepositoryHolder repositoryHolder;
    private final InputValidator inputValidator;

    public ProductCatalogueService(
            com.catalogue.repository.ProductRepository productRepository,
            CatalogueProperties properties
    ) {
        Objects.requireNonNull(productRepository, "productRepository must not be null");
        Objects.requireNonNull(properties, "properties must not be null");
        this.repositoryHolder = new ProductRepositoryHolder(productRepository);
        this.inputValidator = new InputValidator(properties);
    }

    public PagedResult<Product> search(CatalogueSearchCriteria rawCriteria) {
        // Strict security & boundary validation BEFORE touching the repository
        ValidatedCriteria criteria = inputValidator.validate(rawCriteria);

        long startNanos = System.nanoTime();

        List<Product> source = repositoryHolder.repository().findAll();
        if (source == null || source.isEmpty()) {
            long duration = System.nanoTime() - startNanos;
            return new PagedResult<>(
                    List.of(),
                    criteria.page(),
                    criteria.pageSize(),
                    0L,
                    0,
                    false,
                    false,
                    duration
            );
        }

        String queryLower = criteria.query().toLowerCase(Locale.ROOT);
        String categoryLower = criteria.category().toLowerCase(Locale.ROOT);

        Comparator<Product> comparator = buildComparator(criteria.sortField(), criteria.sortDirection());

        List<Product> matched = source.stream()
                .filter(Product::active)
                .filter(product -> matchesQuery(product, queryLower))
                .filter(product -> matchesCategory(product, categoryLower))
                .filter(product -> matchesPriceRange(product, criteria))
                .filter(product -> !criteria.inStockOnly() || product.stockQuantity() > 0)
                .sorted(comparator)
                .toList();

        long totalItems = matched.size();
        int pageSize = criteria.pageSize();
        int page = criteria.page();
        int totalPages = totalItems == 0 ? 0 : (int) Math.ceil((double) totalItems / pageSize);

        int fromIndex = page * pageSize;
        List<Product> pageItems;
        if (fromIndex >= matched.size()) {
            pageItems = List.of();
        } else {
            int toIndex = Math.min(fromIndex + pageSize, matched.size());
            pageItems = List.copyOf(matched.subList(fromIndex, toIndex));
        }

        boolean hasNext = (page + 1) < totalPages;
        boolean hasPrevious = page > 0 && totalPages > 0;
        long durationNanos = System.nanoTime() - startNanos;

        return new PagedResult<>(
                pageItems,
                page,
                pageSize,
                totalItems,
                totalPages,
                hasNext,
                hasPrevious,
                durationNanos
        );
    }

    private static boolean matchesQuery(Product product, String queryLower) {
        if (queryLower.isEmpty()) {
            return true;
        }
        return product.name().toLowerCase(Locale.ROOT).contains(queryLower)
                || product.sku().toLowerCase(Locale.ROOT).contains(queryLower)
                || product.category().toLowerCase(Locale.ROOT).contains(queryLower);
    }

    private static boolean matchesCategory(Product product, String categoryLower) {
        if (categoryLower.isEmpty()) {
            return true;
        }
        return product.category().equalsIgnoreCase(categoryLower);
    }

    private static boolean matchesPriceRange(Product product, ValidatedCriteria criteria) {
        if (criteria.minPrice() != null && product.price().compareTo(criteria.minPrice()) < 0) {
            return false;
        }
        if (criteria.maxPrice() != null && product.price().compareTo(criteria.maxPrice()) > 0) {
            return false;
        }
        return true;
    }

    private static Comparator<Product> buildComparator(SortField field, SortDirection direction) {
        Comparator<Product> primary = switch (field) {
            case NAME -> Comparator.comparing(Product::name, String.CASE_INSENSITIVE_ORDER);
            case PRICE -> Comparator.comparing(Product::price);
            case RATING -> Comparator.comparingDouble(Product::rating);
            case STOCK -> Comparator.comparingInt(Product::stockQuantity);
        };
        if (direction == SortDirection.DESC) {
            primary = primary.reversed();
        }
        return primary.thenComparing(Product::id);
    }

    private record ProductRepositoryHolder(com.catalogue.repository.ProductRepository repository) {
    }
}
