package com.boardgametracker.storage;

import com.boardgametracker.model.Identifiable;

import java.util.List;
import java.util.Optional;

/** Storage abstraction so the JSON-file implementation can later be swapped for a database. */
public interface Store<T extends Identifiable> {

    List<T> findAll();

    Optional<T> findById(String id);

    T save(T item);

    boolean delete(String id);
}
