package com.catalogue.benchmark;

import com.catalogue.config.CatalogueProperties;
import com.catalogue.domain.CatalogueSearchCriteria;
import com.catalogue.domain.PagedResult;
import com.catalogue.domain.Product;
import com.catalogue.domain.SortDirection;
import com.catalogue.domain.SortField;
import com.catalogue.repository.InMemoryProductRepository;
import com.catalogue.repository.ProductFixtureGenerator;
import com.catalogue.service.ProductCatalogueService;

import java.math.BigDecimal;
import java.util.List;

public final class BenchmarkRunner {
    private BenchmarkRunner() {
    }

    public static BenchmarkReport run(CatalogueProperties properties) {
        long genStart = System.nanoTime();
        List<Product> products = ProductFixtureGenerator.generate(properties.recordCount());
        long genNanos = System.nanoTime() - genStart;

        InMemoryProductRepository repository = new InMemoryProductRepository(products);
        ProductCatalogueService service = new ProductCatalogueService(repository, properties);

        // Warmup pass for JIT stability
        service.search(CatalogueSearchCriteria.of("Monitor", "Electronics", 0, properties.defaultPageSize()));

        long searchStart = System.nanoTime();
        PagedResult<Product> filteredResult = service.search(new CatalogueSearchCriteria(
                "Pro",
                "Electronics",
                BigDecimal.valueOf(20),
                BigDecimal.valueOf(500),
                true,
                SortField.PRICE,
                SortDirection.DESC,
                0,
                properties.defaultPageSize()
        ));
        long filteredNanos = System.nanoTime() - searchStart;

        long fullSortStart = System.nanoTime();
        PagedResult<Product> fullScanResult = service.search(new CatalogueSearchCriteria(
                "",
                "",
                null,
                null,
                false,
                SortField.RATING,
                SortDirection.DESC,
                5,
                properties.maxPageSize()
        ));
        long fullSortNanos = System.nanoTime() - fullSortStart;

        return new BenchmarkReport(
                properties.recordCount(),
                genNanos,
                filteredNanos,
                fullSortNanos,
                filteredResult.totalItems(),
                fullScanResult.totalItems()
        );
    }

    public record BenchmarkReport(
            int recordCount,
            long generationNanos,
            long filteredSearchNanos,
            long fullSortPaginationNanos,
            long filteredMatches,
            long activeTotalItems
    ) {
        public double generationMillis() {
            return generationNanos / 1_000_000.0;
        }

        public double filteredSearchMillis() {
            return filteredSearchNanos / 1_000_000.0;
        }

        public double fullSortPaginationMillis() {
            return fullSortPaginationNanos / 1_000_000.0;
        }
    }
}
