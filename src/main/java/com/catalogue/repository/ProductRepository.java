package com.catalogue.repository;

import com.catalogue.domain.Product;

import java.util.List;
import java.util.Optional;

public interface ProductRepository {
    List<Product> findAll();

    Optional<Product> findById(String id);

    long count();
}
