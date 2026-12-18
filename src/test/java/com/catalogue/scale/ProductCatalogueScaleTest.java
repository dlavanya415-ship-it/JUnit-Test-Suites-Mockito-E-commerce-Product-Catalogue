package com.catalogue.scale;

import com.catalogue.benchmark.BenchmarkRunner;
import com.catalogue.benchmark.BenchmarkRunner.BenchmarkReport;
import com.catalogue.config.CatalogueProperties;
import com.catalogue.domain.CatalogueSearchCriteria;
import com.catalogue.domain.PagedResult;
import com.catalogue.domain.Product;
import com.catalogue.domain.SortDirection;
import com.catalogue.domain.SortField;
import com.catalogue.repository.InMemoryProductRepository;
import com.catalogue.service.ProductCatalogueService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Locale;

import static org.assertj.core.api.Assertions.assertThat;

class ProductCatalogueScaleTest {

    @Test
    @DisplayName("Generates, filters, sorts, and paginates 20,000 product records with nanoTime instrumentation")
    void processesTwentyThousandRecordsWithinBudget() {
        CatalogueProperties properties = CatalogueProperties.defaults();
        BenchmarkReport report = BenchmarkRunner.run(properties);

        System.out.printf(Locale.ROOT,
                "SCALE_BENCHMARK records=%d genMs=%.3f filteredSearchMs=%.3f fullSortPageMs=%.3f filteredMatches=%d activeTotal=%d%n",
                report.recordCount(),
                report.generationMillis(),
                report.filteredSearchMillis(),
                report.fullSortPaginationMillis(),
                report.filteredMatches(),
                report.activeTotalItems()
        );

        assertThat(report.recordCount()).isEqualTo(20_000);
        assertThat(report.activeTotalItems()).isEqualTo(19_600L);
        assertThat(report.filteredMatches()).isPositive();
        assertThat(report.generationNanos()).isPositive();
        assertThat(report.filteredSearchNanos()).isPositive();
        assertThat(report.fullSortPaginationNanos()).isPositive();
        assertThat(report.fullSortPaginationMillis()).isLessThan(2000.0);
    }

    @Test
    @DisplayName("Maintains deterministic pagination order across adjacent pages on 20,000 records")
    void deterministicPaginationAcross20kRecords() {
        CatalogueProperties properties = CatalogueProperties.defaults();
        InMemoryProductRepository repository = InMemoryProductRepository.withGeneratedRecords(20_000);
        ProductCatalogueService service = new ProductCatalogueService(repository, properties);

        PagedResult<Product> page0 = service.search(new CatalogueSearchCriteria(
                "", "Electronics", BigDecimal.TEN, BigDecimal.valueOf(600),
                true, SortField.PRICE, SortDirection.ASC, 0, 20
        ));
        PagedResult<Product> page1 = service.search(new CatalogueSearchCriteria(
                "", "Electronics", BigDecimal.TEN, BigDecimal.valueOf(600),
                true, SortField.PRICE, SortDirection.ASC, 1, 20
        ));

        assertThat(page0.items()).hasSize(20);
        assertThat(page1.items()).hasSize(20);
        assertThat(page0.items().getLast().price())
                .isLessThanOrEqualTo(page1.items().getFirst().price());
        assertThat(page0.items())
                .extracting(Product::id)
                .doesNotContainAnyElementsOf(page1.items().stream().map(Product::id).toList());
    }
}
