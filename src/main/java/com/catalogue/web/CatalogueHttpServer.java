package com.catalogue.web;

import com.catalogue.benchmark.BenchmarkRunner;
import com.catalogue.benchmark.BenchmarkRunner.BenchmarkReport;
import com.catalogue.config.CatalogueProperties;
import com.catalogue.domain.CatalogueSearchCriteria;
import com.catalogue.domain.PagedResult;
import com.catalogue.domain.Product;
import com.catalogue.domain.SortDirection;
import com.catalogue.domain.SortField;
import com.catalogue.exception.CatalogueException;
import com.catalogue.exception.InvalidPaginationBoundsException;
import com.catalogue.exception.InvalidSearchInputException;
import com.catalogue.service.ProductCatalogueService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.Executors;

public final class CatalogueHttpServer {
    private final CatalogueProperties properties;
    private final ProductCatalogueService catalogueService;
    private final ObjectMapper objectMapper;
    private HttpServer server;

    public CatalogueHttpServer(CatalogueProperties properties, ProductCatalogueService catalogueService) {
        this.properties = properties;
        this.catalogueService = catalogueService;
        this.objectMapper = new ObjectMapper().enable(SerializationFeature.INDENT_OUTPUT);
    }

    public void start() throws IOException {
        this.server = HttpServer.create(new InetSocketAddress("0.0.0.0", properties.serverPort()), 0);
        this.server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());

        this.server.createContext("/health", this::handleHealth);
        this.server.createContext("/api/products", this::handleSearch);
        this.server.createContext("/api/benchmark", this::handleBenchmark);

        this.server.start();
    }

    public void stop(int delaySeconds) {
        if (this.server != null) {
            this.server.stop(delaySeconds);
        }
    }

    private void handleHealth(HttpExchange exchange) throws IOException {
        if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, Map.of("errorCode", "METHOD_NOT_ALLOWED", "message", "Only GET is supported"));
            return;
        }
        sendJson(exchange, 200, Map.of(
                "status", "UP",
                "appName", properties.appName(),
                "recordCount", properties.recordCount(),
                "defaultPageSize", properties.defaultPageSize(),
                "maxPageSize", properties.maxPageSize()
        ));
    }

    private void handleSearch(HttpExchange exchange) throws IOException {
        if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, Map.of("errorCode", "METHOD_NOT_ALLOWED", "message", "Only GET is supported"));
            return;
        }
        try {
            Map<String, String> params = parseQueryParams(exchange.getRequestURI().getRawQuery());
            CatalogueSearchCriteria criteria = buildCriteria(params);
            PagedResult<Product> result = catalogueService.search(criteria);
            sendJson(exchange, 200, result);
        } catch (CatalogueException ex) {
            sendJson(exchange, 400, Map.of(
                    "errorCode", ex.getErrorCode(),
                    "message", ex.getMessage()
            ));
        } catch (Exception ex) {
            sendJson(exchange, 500, Map.of(
                    "errorCode", "INTERNAL_ERROR",
                    "message", "An unexpected error occurred while processing the request"
            ));
        }
    }

    private void handleBenchmark(HttpExchange exchange) throws IOException {
        if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, Map.of("errorCode", "METHOD_NOT_ALLOWED", "message", "Only GET is supported"));
            return;
        }
        BenchmarkReport report = BenchmarkRunner.run(properties);
        sendJson(exchange, 200, Map.of(
                "recordCount", report.recordCount(),
                "generationNanos", report.generationNanos(),
                "generationMillis", report.generationMillis(),
                "filteredSearchNanos", report.filteredSearchNanos(),
                "filteredSearchMillis", report.filteredSearchMillis(),
                "fullSortPaginationNanos", report.fullSortPaginationNanos(),
                "fullSortPaginationMillis", report.fullSortPaginationMillis(),
                "filteredMatches", report.filteredMatches(),
                "activeTotalItems", report.activeTotalItems()
        ));
    }

    private CatalogueSearchCriteria buildCriteria(Map<String, String> params) {
        String query = params.get("q");
        String category = params.get("category");
        BigDecimal minPrice = parseDecimal(params.get("minPrice"), "minPrice");
        BigDecimal maxPrice = parseDecimal(params.get("maxPrice"), "maxPrice");
        boolean inStockOnly = Boolean.parseBoolean(params.getOrDefault("inStockOnly", "false"));
        SortField sortField = parseSortField(params.get("sort"));
        SortDirection sortDirection = parseSortDirection(params.get("dir"));
        int page = parseIntOrDefault(params.get("page"), 0, "page");
        Integer pageSize = params.containsKey("pageSize") && !params.get("pageSize").isBlank()
                ? parseIntOrDefault(params.get("pageSize"), properties.defaultPageSize(), "pageSize")
                : null;

        return new CatalogueSearchCriteria(
                query,
                category,
                minPrice,
                maxPrice,
                inStockOnly,
                sortField,
                sortDirection,
                page,
                pageSize
        );
    }

    private static BigDecimal parseDecimal(String raw, String field) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return new BigDecimal(raw.trim());
        } catch (NumberFormatException ex) {
            throw new InvalidPaginationBoundsException("Invalid numeric value for " + field);
        }
    }

    private static int parseIntOrDefault(String raw, int fallback, String field) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        try {
            return Integer.parseInt(raw.trim());
        } catch (NumberFormatException ex) {
            throw new InvalidPaginationBoundsException("Invalid integer value for " + field);
        }
    }

    private static SortField parseSortField(String raw) {
        if (raw == null || raw.isBlank()) {
            return SortField.NAME;
        }
        return switch (raw.trim().toUpperCase()) {
            case "NAME" -> SortField.NAME;
            case "PRICE" -> SortField.PRICE;
            case "RATING" -> SortField.RATING;
            case "STOCK" -> SortField.STOCK;
            default -> throw new InvalidSearchInputException("Unsupported sort field");
        };
    }

    private static SortDirection parseSortDirection(String raw) {
        if (raw == null || raw.isBlank()) {
            return SortDirection.ASC;
        }
        return switch (raw.trim().toUpperCase()) {
            case "ASC" -> SortDirection.ASC;
            case "DESC" -> SortDirection.DESC;
            default -> throw new InvalidSearchInputException("Unsupported sort direction");
        };
    }

    private static Map<String, String> parseQueryParams(String rawQuery) {
        Map<String, String> result = new HashMap<>();
        if (rawQuery == null || rawQuery.isBlank()) {
            return result;
        }
        String[] pairs = rawQuery.split("&");
        for (String pair : pairs) {
            if (pair.isEmpty()) {
                continue;
            }
            int idx = pair.indexOf('=');
            String key = idx > 0 ? decode(pair.substring(0, idx)) : decode(pair);
            String val = idx > 0 && idx < pair.length() - 1 ? decode(pair.substring(idx + 1)) : "";
            result.put(key, val);
        }
        return result;
    }

    private static String decode(String encoded) {
        return URLDecoder.decode(encoded, StandardCharsets.UTF_8);
    }

    private void sendJson(HttpExchange exchange, int status, Object payload) throws IOException {
        byte[] bytes = objectMapper.writeValueAsBytes(payload);
        Headers headers = exchange.getResponseHeaders();
        headers.set("Content-Type", "application/json; charset=UTF-8");
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }
}
