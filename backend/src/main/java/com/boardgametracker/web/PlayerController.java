package com.boardgametracker.web;

import com.boardgametracker.model.Player;
import com.boardgametracker.service.PlayerService;
import com.boardgametracker.service.StatsService;
import com.boardgametracker.web.dto.Dtos.DeleteResult;
import com.boardgametracker.web.dto.Dtos.PlayerRequest;
import com.boardgametracker.web.dto.Dtos.PlayerStats;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/players")
public class PlayerController {

    private final PlayerService players;
    private final StatsService stats;

    public PlayerController(PlayerService players, StatsService stats) {
        this.players = players;
        this.stats = stats;
    }

    @GetMapping
    public List<Player> list(@RequestParam(defaultValue = "false") boolean includeArchived) {
        return players.list(includeArchived);
    }

    @GetMapping("/{id}")
    public Player get(@PathVariable String id) {
        return players.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Player create(@Valid @RequestBody PlayerRequest req) {
        return players.create(req);
    }

    @PutMapping("/{id}")
    public Player update(@PathVariable String id, @Valid @RequestBody PlayerRequest req) {
        return players.update(id, req);
    }

    @DeleteMapping("/{id}")
    public DeleteResult delete(@PathVariable String id) {
        return players.delete(id);
    }

    @GetMapping("/{id}/stats")
    public PlayerStats stats(@PathVariable String id) {
        return stats.playerStats(id);
    }
}
