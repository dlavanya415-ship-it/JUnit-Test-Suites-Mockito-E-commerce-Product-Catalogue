package com.catalogue;

import com.catalogue.benchmark.BenchmarkRunner;
import com.catalogue.benchmark.BenchmarkRunner.BenchmarkReport;
import com.catalogue.config.CatalogueProperties;
import com.catalogue.config.ConfigLoader;
import com.catalogue.repository.InMemoryProductRepository;
import com.catalogue.service.ProductCatalogueService;
import com.catalogue.web.CatalogueHttpServer;

import java.io.IOException;
import java.util.Arrays;
import java.util.Locale;

public final class Application {
    private Application() {
    }

    public static void main(String[] args) throws IOException {
        CatalogueProperties properties = ConfigLoader.load();

        if (Arrays.asList(args).contains("--benchmark")) {
            BenchmarkReport report = BenchmarkRunner.run(properties);
            System.out.printf(Locale.ROOT,
                    "BENCHMARK|%s|records=%d|genMs=%.3f|filteredSearchMs=%.3f|fullSortPageMs=%.3f|filteredMatches=%d|activeItems=%d%n",
                    properties.appName(),
                    report.recordCount(),
                    report.generationMillis(),
                    report.filteredSearchMillis(),
                    report.fullSortPaginationMillis(),
                    report.filteredMatches(),
                    report.activeTotalItems()
            );
            return;
        }

        long loadStart = System.nanoTime();
        InMemoryProductRepository repository = InMemoryProductRepository.withGeneratedRecords(properties.recordCount());
        long loadMillis = (System.nanoTime() - loadStart) / 1_000_000L;

        ProductCatalogueService service = new ProductCatalogueService(repository, properties);
        CatalogueHttpServer server = new CatalogueHttpServer(properties, service);
        server.start();

        Runtime.getRuntime().addShutdownHook(new Thread(() -> server.stop(1)));
        System.out.printf(Locale.ROOT,
                "%s listening on port %d with %d records (fixture loaded in %d ms)%n",
                properties.appName(),
                properties.serverPort(),
                repository.count(),
                loadMillis
        );
    }
}
