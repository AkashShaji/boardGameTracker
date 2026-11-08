package com.boardgametracker.service;

import com.boardgametracker.model.Match;
import com.boardgametracker.model.Player;
import com.boardgametracker.storage.Store;
import com.boardgametracker.web.dto.Dtos.DeleteResult;
import com.boardgametracker.web.dto.Dtos.PlayerRequest;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@Service
public class PlayerService {

    private final Store<Player> players;
    private final Store<Match> matches;

    public PlayerService(Store<Player> players, Store<Match> matches) {
        this.players = players;
        this.matches = matches;
    }

    public List<Player> list(boolean includeArchived) {
        return players.findAll().stream()
                .filter(p -> includeArchived || !p.archived())
                .sorted(Comparator.comparing(Player::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    public Player get(String id) {
        return players.findById(id).orElseThrow(() -> Errors.notFound("Player", id));
    }

    public synchronized Player create(PlayerRequest req) {
        String name = req.name().trim();
        requireUniqueName(name, null);
        return players.save(new Player(UUID.randomUUID().toString(), name, Instant.now(),
                Boolean.TRUE.equals(req.archived())));
    }

    public synchronized Player update(String id, PlayerRequest req) {
        Player existing = get(id);
        String name = req.name().trim();
        requireUniqueName(name, id);
        boolean archived = req.archived() == null ? existing.archived() : req.archived();
        return players.save(new Player(id, name, existing.createdAt(), archived));
    }

    /** Deletes an unused player; archives one that appears in any match so history stays intact. */
    public synchronized DeleteResult delete(String id) {
        Player existing = get(id);
        boolean used = matches.findAll().stream()
                .flatMap(m -> m.participants().stream())
                .anyMatch(p -> p.playerId().equals(id));
        if (used) {
            players.save(new Player(id, existing.name(), existing.createdAt(), true));
            return new DeleteResult("archived");
        }
        players.delete(id);
        return new DeleteResult("deleted");
    }

    private void requireUniqueName(String name, String ignoreId) {
        boolean taken = players.findAll().stream()
                .anyMatch(p -> !p.id().equals(ignoreId) && p.name().equalsIgnoreCase(name));
        if (taken) {
            throw Errors.conflict("A player named '" + name + "' already exists");
        }
    }
}
