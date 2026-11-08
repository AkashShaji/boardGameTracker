package com.boardgametracker.storage;

import com.boardgametracker.model.Identifiable;
import tools.jackson.databind.JavaType;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Keeps a whole collection in memory and rewrites its JSON file on every change.
 * Writes go to a temp file first and are then moved over the real file, so a crash
 * mid-write never leaves a half-written file behind.
 */
public class JsonFileStore<T extends Identifiable> implements Store<T> {

    static final int SCHEMA_VERSION = 1;

    /** On-disk envelope: {"schemaVersion": 1, "items": [...]}. */
    public record StoreFile<E>(int schemaVersion, List<E> items) {
    }

    private final Path file;
    private final JsonMapper mapper;
    private final JavaType fileType;
    private final Map<String, T> items = new LinkedHashMap<>();

    public JsonFileStore(Path file, Class<T> itemType, JsonMapper mapper) {
        this.file = file;
        this.mapper = mapper;
        this.fileType = mapper.getTypeFactory().constructParametricType(StoreFile.class, itemType);
        load();
    }

    private void load() {
        if (!Files.exists(file)) {
            return;
        }
        try (InputStream in = Files.newInputStream(file)) {
            StoreFile<T> data = mapper.readValue(in, fileType);
            if (data.items() != null) {
                data.items().forEach(item -> items.put(item.id(), item));
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Could not read " + file, e);
        }
    }

    private void persist() {
        try {
            Files.createDirectories(file.toAbsolutePath().getParent());
            Path tmp = file.resolveSibling(file.getFileName() + ".tmp");
            try (OutputStream out = Files.newOutputStream(tmp)) {
                mapper.writerWithDefaultPrettyPrinter()
                        .writeValue(out, new StoreFile<>(SCHEMA_VERSION, new ArrayList<>(items.values())));
            }
            try {
                Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (IOException atomicNotSupported) {
                Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Could not write " + file, e);
        }
    }

    @Override
    public synchronized List<T> findAll() {
        return List.copyOf(items.values());
    }

    @Override
    public synchronized Optional<T> findById(String id) {
        return Optional.ofNullable(items.get(id));
    }

    @Override
    public synchronized T save(T item) {
        items.put(item.id(), item);
        persist();
        return item;
    }

    @Override
    public synchronized boolean delete(String id) {
        boolean removed = items.remove(id) != null;
        if (removed) {
            persist();
        }
        return removed;
    }
}
