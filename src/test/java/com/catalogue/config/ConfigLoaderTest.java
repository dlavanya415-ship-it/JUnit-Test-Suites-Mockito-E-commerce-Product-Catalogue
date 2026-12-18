package com.catalogue.config;

import com.catalogue.exception.ConfigurationException;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ConfigLoaderTest {

    @Test
    void loadsDefaultsFromApplicationYml() {
        CatalogueProperties props = ConfigLoader.load(key -> null);

        assertThat(props.appName()).isEqualTo("Product Catalogue Service");
        assertThat(props.serverPort()).isEqualTo(8080);
        assertThat(props.recordCount()).isEqualTo(20_000);
        assertThat(props.defaultPageSize()).isEqualTo(20);
        assertThat(props.maxPageSize()).isEqualTo(100);
    }

    @Test
    void appliesEnvironmentVariableOverrides() {
        Map<String, String> env = Map.of(
                "APP_NAME", "Custom Catalogue",
                "SERVER_PORT", "9090",
                "CATALOGUE_RECORD_COUNT", "25000",
                "CATALOGUE_DEFAULT_PAGE_SIZE", "25",
                "CATALOGUE_MAX_PAGE_SIZE", "200"
        );

        CatalogueProperties props = ConfigLoader.load(env::get);

        assertThat(props.appName()).isEqualTo("Custom Catalogue");
        assertThat(props.serverPort()).isEqualTo(9090);
        assertThat(props.recordCount()).isEqualTo(25_000);
        assertThat(props.defaultPageSize()).isEqualTo(25);
        assertThat(props.maxPageSize()).isEqualTo(200);
    }

    @Test
    void failsFastWhenDefaultPageSizeExceedsMaxPageSize() {
        Map<String, String> env = Map.of(
                "CATALOGUE_DEFAULT_PAGE_SIZE", "150",
                "CATALOGUE_MAX_PAGE_SIZE", "100"
        );

        assertThatThrownBy(() -> ConfigLoader.load(env::get))
                .isInstanceOf(ConfigurationException.class);
    }
}
