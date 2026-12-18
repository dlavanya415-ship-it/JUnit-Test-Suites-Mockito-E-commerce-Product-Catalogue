package com.catalogue.service;

import com.catalogue.config.CatalogueProperties;
import com.catalogue.domain.CatalogueSearchCriteria;
import com.catalogue.domain.PagedResult;
import com.catalogue.domain.Product;
import com.catalogue.domain.SortDirection;
import com.catalogue.domain.SortField;
import com.catalogue.exception.InvalidPaginationBoundsException;
import com.catalogue.exception.InvalidSearchInputException;
import com.catalogue.repository.ProductRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductCatalogueServiceTest {

    @Mock
    private ProductRepository productRepository;

    private CatalogueProperties properties;
    private ProductCatalogueService service;

    private static final List<Product> SAMPLE_PRODUCTS = List.of(
            new Product("PRD-001", "SKU-ELE-001", "Nordic Studio Monitor", "Electronics", new BigDecimal("299.99"), 18, 4.8, true),
            new Product("PRD-002", "SKU-ELE-002", "Compact Mechanical Keyboard", "Electronics", new BigDecimal("149.50"), 0, 4.6, true),
            new Product("PRD-003", "SKU-ELE-003", "Precision Studio Microphone", "Audio & Acoustics", new BigDecimal("189.00"), 12, 4.9, true),
            new Product("PRD-004", "SKU-HOM-004", "Carbon Espresso Press", "Home & Kitchen", new BigDecimal("89.99"), 30, 4.5, true),
            new Product("PRD-005", "SKU-ELE-005", "Legacy Discontinued Monitor", "Electronics", new BigDecimal("120.00"), 5, 3.8, false),
            new Product("PRD-006", "SKU-LIG-006", "Lumen Desk Lamp", "Lighting", new BigDecimal("64.00"), 42, 4.4, true)
    );

    @BeforeEach
    void setUp() {
        properties = new CatalogueProperties(
                "Test Catalogue",
                8080,
                20_000,
                2,
                50,
                100,
                1000
        );
        service = new ProductCatalogueService(productRepository, properties);
    }

    @Nested
    @DisplayName("Normal filtering, sorting, and pagination")
    class NormalQueries {

        @Test
        @DisplayName("Filters active products by query and category, sorted by price descending")
        void filtersAndSortsWithPagination() {
            when(productRepository.findAll()).thenReturn(SAMPLE_PRODUCTS);

            CatalogueSearchCriteria criteria = new CatalogueSearchCriteria(
                    "Monitor",
                    "Electronics",
                    null,
                    null,
                    false,
                    SortField.PRICE,
                    SortDirection.DESC,
                    0,
                    10
            );

            PagedResult<Product> result = service.search(criteria);

            verify(productRepository, times(1)).findAll();
            assertThat(result.items())
                    .extracting(Product::id)
                    .containsExactly("PRD-001"); // PRD-005 is inactive
            assertThat(result.totalItems()).isEqualTo(1L);
            assertThat(result.totalPages()).isEqualTo(1);
            assertThat(result.hasNext()).isFalse();
            assertThat(result.hasPrevious()).isFalse();
            assertThat(result.durationNanos()).isPositive();
        }

        @Test
        @DisplayName("Uses configured default pageSize when pageSize is null and slices pages accurately")
        void appliesDefaultPageSizeAndSlicesPages() {
            when(productRepository.findAll()).thenReturn(SAMPLE_PRODUCTS);

            PagedResult<Product> page0 = service.search(new CatalogueSearchCriteria(
                    "", "", null, null, false, SortField.NAME, SortDirection.ASC, 0, null
            ));
            PagedResult<Product> page1 = service.search(new CatalogueSearchCriteria(
                    "", "", null, null, false, SortField.NAME, SortDirection.ASC, 1, null
            ));
            PagedResult<Product> page2 = service.search(new CatalogueSearchCriteria(
                    "", "", null, null, false, SortField.NAME, SortDirection.ASC, 2, null
            ));

            verify(productRepository, times(3)).findAll();
            assertThat(page0.pageSize()).isEqualTo(2);
            assertThat(page0.totalItems()).isEqualTo(5L);
            assertThat(page0.totalPages()).isEqualTo(3);
            assertThat(page0.hasNext()).isTrue();
            assertThat(page0.hasPrevious()).isFalse();

            assertThat(page1.hasNext()).isTrue();
            assertThat(page1.hasPrevious()).isTrue();

            assertThat(page2.items()).hasSize(1);
            assertThat(page2.hasNext()).isFalse();
            assertThat(page2.hasPrevious()).isTrue();
        }

        @Test
        @DisplayName("Filters by inStockOnly and inclusive price range")
        void filtersByStockAndPriceRange() {
            when(productRepository.findAll()).thenReturn(SAMPLE_PRODUCTS);

            PagedResult<Product> result = service.search(new CatalogueSearchCriteria(
                    "",
                    "",
                    new BigDecimal("80.00"),
                    new BigDecimal("200.00"),
                    true,
                    SortField.RATING,
                    SortDirection.DESC,
                    0,
                    10
            ));

            assertThat(result.items())
                    .extracting(Product::id)
                    .containsExactly("PRD-003", "PRD-004"); // PRD-002 has 0 stock
        }
    }

    @Nested
    @DisplayName("Edge cases: empty and out-of-range pages")
    class EdgeCases {

        @Test
        @DisplayName("Returns empty PagedResult when repository has zero records")
        void emptyRepositoryReturnsEmptyPage() {
            when(productRepository.findAll()).thenReturn(List.of());

            PagedResult<Product> result = service.search(CatalogueSearchCriteria.of("Monitor", "", 0, 10));

            verify(productRepository, times(1)).findAll();
            assertThat(result.items()).isEmpty();
            assertThat(result.totalItems()).isZero();
            assertThat(result.totalPages()).isZero();
            assertThat(result.hasNext()).isFalse();
            assertThat(result.hasPrevious()).isFalse();
        }

        @Test
        @DisplayName("Returns empty items list safely when requested page exceeds totalPages")
        void outOfRangePageReturnsEmptyItemsSafely() {
            when(productRepository.findAll()).thenReturn(SAMPLE_PRODUCTS);

            PagedResult<Product> result = service.search(CatalogueSearchCriteria.of("", "", 50, 10));

            verify(productRepository, times(1)).findAll();
            assertThat(result.items()).isEmpty();
            assertThat(result.totalItems()).isEqualTo(5L);
            assertThat(result.totalPages()).isEqualTo(1);
            assertThat(result.hasNext()).isFalse();
            assertThat(result.hasPrevious()).isTrue();
        }

        @Test
        @DisplayName("Handles null list from repository defensively")
        void nullRepositoryReturnHandledSafely() {
            when(productRepository.findAll()).thenReturn(null);

            PagedResult<Product> result = service.search(CatalogueSearchCriteria.of(null, null, 0, 10));

            verify(productRepository, times(1)).findAll();
            assertThat(result.items()).isEmpty();
            assertThat(result.totalItems()).isZero();
        }
    }

    @Nested
    @DisplayName("Security & interaction safety: verifyNoInteractions on invalid input")
    class SecurityAndInteractionSafety {

        @ParameterizedTest
        @ValueSource(strings = {
                "<script>alert(1)</script>",
                "monitor < img",
                "desk > lamp",
                "lamp\r\nInjected-Header: evil",
                "lamp\nnext",
                "lamp\rnext",
                "lamp\u0000nullbyte",
                "lamp\u001Bescape"
        })
        @DisplayName("Rejects HTML angle brackets, CRLF, and control characters before calling repository")
        void rejectsMaliciousQueryAndNeverTouchesRepository(String maliciousQuery) {
            CatalogueSearchCriteria criteria = CatalogueSearchCriteria.of(maliciousQuery, "", 0, 10);

            assertThatThrownBy(() -> service.search(criteria))
                    .isInstanceOf(InvalidSearchInputException.class)
                    .hasMessageNotContaining(maliciousQuery);

            verifyNoInteractions(productRepository);
        }

        @Test
        @DisplayName("Rejects malicious category filter before calling repository")
        void rejectsMaliciousCategoryAndNeverTouchesRepository() {
            CatalogueSearchCriteria criteria = CatalogueSearchCriteria.of("Lamp", "Lighting<script>", 0, 10);

            assertThatThrownBy(() -> service.search(criteria))
                    .isInstanceOf(InvalidSearchInputException.class);

            verifyNoInteractions(productRepository);
        }

        @Test
        @DisplayName("Rejects query exceeding maxQueryLength before calling repository")
        void rejectsOversizedQueryAndNeverTouchesRepository() {
            String oversized = "a".repeat(properties.maxQueryLength() + 1);
            CatalogueSearchCriteria criteria = CatalogueSearchCriteria.of(oversized, "", 0, 10);

            assertThatThrownBy(() -> service.search(criteria))
                    .isInstanceOf(InvalidSearchInputException.class)
                    .hasMessageContaining("exceeds maximum length");

            verifyNoInteractions(productRepository);
        }

        @Test
        @DisplayName("Rejects negative page, out-of-bounds page, and invalid pageSize before calling repository")
        void rejectsInvalidPaginationBoundsAndNeverTouchesRepository() {
            assertThatThrownBy(() -> service.search(CatalogueSearchCriteria.of("Lamp", "", -1, 10)))
                    .isInstanceOf(InvalidPaginationBoundsException.class);

            assertThatThrownBy(() -> service.search(CatalogueSearchCriteria.of("Lamp", "", 1001, 10)))
                    .isInstanceOf(InvalidPaginationBoundsException.class);

            assertThatThrownBy(() -> service.search(CatalogueSearchCriteria.of("Lamp", "", 0, 0)))
                    .isInstanceOf(InvalidPaginationBoundsException.class);

            assertThatThrownBy(() -> service.search(CatalogueSearchCriteria.of("Lamp", "", 0, 51)))
                    .isInstanceOf(InvalidPaginationBoundsException.class);

            verifyNoInteractions(productRepository);
        }

        @Test
        @DisplayName("Rejects negative or inverted price bounds before calling repository")
        void rejectsInvalidPriceBoundsAndNeverTouchesRepository() {
            CatalogueSearchCriteria negativeMin = new CatalogueSearchCriteria(
                    "", "", new BigDecimal("-1.00"), null, false, SortField.NAME, SortDirection.ASC, 0, 10
            );
            CatalogueSearchCriteria inverted = new CatalogueSearchCriteria(
                    "", "", new BigDecimal("200.00"), new BigDecimal("100.00"), false, SortField.NAME, SortDirection.ASC, 0, 10
            );

            assertThatThrownBy(() -> service.search(negativeMin))
                    .isInstanceOf(InvalidPaginationBoundsException.class);
            assertThatThrownBy(() -> service.search(inverted))
                    .isInstanceOf(InvalidPaginationBoundsException.class);

            verifyNoInteractions(productRepository);
        }

        @Test
        @DisplayName("Rejects null search criteria before calling repository")
        void rejectsNullCriteria() {
            assertThatThrownBy(() -> service.search(null))
                    .isInstanceOf(InvalidSearchInputException.class);

            verifyNoInteractions(productRepository);
        }
    }
}
