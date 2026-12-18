package com.catalogue.repository;

import com.catalogue.domain.Product;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

public final class ProductFixtureGenerator {
    private static final String[] CATEGORIES = {
            "Electronics",
            "Home & Kitchen",
            "Apparel",
            "Office & Stationery",
            "Sports & Outdoors",
            "Audio & Acoustics",
            "Lighting",
            "Hardware & Tools"
    };

    private static final String[] ADJECTIVES = {
            "Precision", "Nordic", "Compact", "Ergonomic", "Modular",
            "Pro", "Essential", "Studio", "Field", "Apex",
            "Ultra", "Craft", "Vector", "Carbon", "Lumen"
    };

    private static final String[] NOUNS = {
            "Monitor", "Kettle", "Jacket", "Desk Lamp", "Microphone",
            "Backpack", "Mechanical Keyboard", "Espresso Press", "Trail Boots",
            "Torque Wrench", "Headphones", "Router", "Thermos", "Tripod", "Notebook"
    };

    private ProductFixtureGenerator() {
    }

    public static List<Product> generate(int count) {
        if (count < 0) {
            throw new IllegalArgumentException("Record count must not be negative");
        }
        List<Product> products = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            String id = String.format("PRD-%06d", i + 1);
            String category = CATEGORIES[i % CATEGORIES.length];
            String adj = ADJECTIVES[(i * 7) % ADJECTIVES.length];
            String noun = NOUNS[(i * 13) % NOUNS.length];
            String sku = String.format("SKU-%s-%05d", category.substring(0, 3).toUpperCase(), i + 1);
            String name = adj + " " + noun + " Series " + ((i % 90) + 10);

            int cents = 1299 + ((i * 379) % 85000);
            BigDecimal price = BigDecimal.valueOf(cents, 2).setScale(2, RoundingMode.HALF_UP);
            int stockQuantity = (i % 19 == 0) ? 0 : ((i * 11) % 250) + 1;
            double rating = Math.round((3.1 + ((i * 17) % 20) * 0.095) * 10.0) / 10.0;
            boolean active = (i % 50 != 49);

            products.add(new Product(id, sku, name, category, price, stockQuantity, rating, active));
        }
        return List.copyOf(products);
    }
}
