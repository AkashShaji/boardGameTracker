package com.boardgametracker.service;

import com.boardgametracker.model.Game;
import com.boardgametracker.model.Match;
import com.boardgametracker.model.Scoring;
import com.boardgametracker.model.StatDefinition;
import com.boardgametracker.storage.Store;
import com.boardgametracker.web.dto.Dtos.DeleteResult;
import com.boardgametracker.web.dto.Dtos.GameRequest;
import com.boardgametracker.web.dto.Dtos.GameSummary;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class GameService {

    private static final Pattern KEY = Pattern.compile("[a-zA-Z0-9_-]{1,40}");

    private final Store<Game> games;
    private final Store<Match> matches;

    public GameService(Store<Game> games, Store<Match> matches) {
        this.games = games;
        this.matches = matches;
    }

    /** Games with play counts, most recently played first, never-played games last (by name). */
    public List<GameSummary> list(boolean includeArchived) {
        Map<String, List<Match>> byGame = matches.findAll().stream()
                .collect(Collectors.groupingBy(Match::gameId));
        return games.findAll().stream()
                .filter(g -> includeArchived || !g.archived())
                .map(g -> {
                    List<Match> ms = byGame.getOrDefault(g.id(), List.of());
                    LocalDateTime last = ms.stream().map(Match::playedAt)
                            .max(Comparator.naturalOrder()).orElse(null);
                    return new GameSummary(g, ms.size(), last);
                })
                .sorted(Comparator.comparing(GameSummary::lastPlayedAt,
                                Comparator.nullsLast(Comparator.<LocalDateTime>reverseOrder()))
                        .thenComparing(s -> s.game().name(), String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    public Game get(String id) {
        return games.findById(id).orElseThrow(() -> Errors.notFound("Game", id));
    }

    public synchronized Game create(GameRequest req) {
        String name = req.name().trim();
        validate(name, req, null);
        List<StatDefinition> defs = cleanDefinitions(req.statDefinitions());
        Game game = new Game(UUID.randomUUID().toString(), name, req.minPlayers(), req.maxPlayers(),
                defs, req.winCondition(), blankToNull(req.tiebreaker()), Instant.now(),
                Boolean.TRUE.equals(req.archived()));
        requireCategoriesForScoring(game);
        return games.save(game);
    }

    public synchronized Game update(String id, GameRequest req) {
        Game existing = get(id);
        String name = req.name().trim();
        validate(name, req, id);
        List<StatDefinition> defs = req.statDefinitions() == null
                ? existing.statDefinitions()
                : cleanDefinitions(req.statDefinitions());
        requireUsedKeysKept(existing, defs);
        Game game = new Game(id, name, req.minPlayers(), req.maxPlayers(), defs,
                req.winCondition() == null ? existing.winCondition() : req.winCondition(),
                req.tiebreaker() == null ? existing.tiebreaker() : blankToNull(req.tiebreaker()),
                existing.createdAt(),
                req.archived() == null ? existing.archived() : req.archived());
        requireCategoriesForScoring(game);
        return games.save(game);
    }

    /** Deletes a game with no matches; archives one that has match history. */
    public synchronized DeleteResult delete(String id) {
        Game g = get(id);
        boolean used = matches.findAll().stream().anyMatch(m -> m.gameId().equals(id));
        if (used) {
            games.save(new Game(id, g.name(), g.minPlayers(), g.maxPlayers(), g.statDefinitions(),
                    g.winCondition(), g.tiebreaker(), g.createdAt(), true));
            return new DeleteResult("archived");
        }
        games.delete(id);
        return new DeleteResult("deleted");
    }

    private void validate(String name, GameRequest req, String ignoreId) {
        if (req.minPlayers() != null && req.maxPlayers() != null && req.minPlayers() > req.maxPlayers()) {
            throw Errors.badRequest("minPlayers cannot be greater than maxPlayers");
        }
        boolean taken = games.findAll().stream()
                .anyMatch(g -> !g.id().equals(ignoreId) && g.name().equalsIgnoreCase(name));
        if (taken) {
            throw Errors.conflict("A game named '" + name + "' already exists");
        }
    }

    private static List<StatDefinition> cleanDefinitions(List<StatDefinition> defs) {
        if (defs == null) {
            return List.of();
        }
        Set<String> keys = new HashSet<>();
        return defs.stream().map(d -> {
            if (d.key() == null || !KEY.matcher(d.key()).matches()) {
                throw Errors.badRequest("Stat key must be 1-40 letters, digits, '-' or '_': " + d.key());
            }
            if (!keys.add(d.key())) {
                throw Errors.badRequest("Duplicate stat key: " + d.key());
            }
            if (d.label() == null || d.label().isBlank()) {
                throw Errors.badRequest("Stat '" + d.key() + "' needs a label");
            }
            return new StatDefinition(d.key(), d.label().trim(), d.type(), d.scope(), d.aggregate());
        }).toList();
    }

    private static void requireCategoriesForScoring(Game game) {
        if (game.winCondition() != Game.WinCondition.MANUAL && Scoring.categories(game).isEmpty()) {
            throw Errors.badRequest("Add at least one score category to decide winners by score");
        }
    }

    /** Removing a stat that saved matches have values for would silently change old totals. */
    private void requireUsedKeysKept(Game existing, List<StatDefinition> newDefs) {
        Set<String> kept = newDefs.stream().map(StatDefinition::key).collect(Collectors.toSet());
        Set<String> removed = existing.statDefinitions().stream().map(StatDefinition::key)
                .filter(k -> !kept.contains(k)).collect(Collectors.toSet());
        if (removed.isEmpty()) {
            return;
        }
        Set<String> used = matches.findAll().stream()
                .filter(m -> m.gameId().equals(existing.id()))
                .flatMap(m -> m.participants().stream())
                .flatMap(p -> p.stats().keySet().stream())
                .filter(removed::contains)
                .collect(Collectors.toSet());
        if (!used.isEmpty()) {
            String labels = existing.statDefinitions().stream().filter(d -> used.contains(d.key()))
                    .map(StatDefinition::label).collect(Collectors.joining(", "));
            throw Errors.conflict("Can't remove " + labels + ": saved matches have scores for it. Rename it instead.");
        }
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
