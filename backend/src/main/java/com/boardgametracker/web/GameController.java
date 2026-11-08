package com.boardgametracker.web;

import com.boardgametracker.model.Game;
import com.boardgametracker.model.Match;
import com.boardgametracker.service.GameService;
import com.boardgametracker.service.MatchService;
import com.boardgametracker.service.StatsService;
import com.boardgametracker.web.dto.Dtos.DeleteResult;
import com.boardgametracker.web.dto.Dtos.GameRequest;
import com.boardgametracker.web.dto.Dtos.GameSummary;
import com.boardgametracker.web.dto.Dtos.LeaderboardRow;
import com.boardgametracker.web.dto.Dtos.MatchRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/games")
public class GameController {

    private final GameService games;
    private final MatchService matches;
    private final StatsService stats;

    public GameController(GameService games, MatchService matches, StatsService stats) {
        this.games = games;
        this.matches = matches;
        this.stats = stats;
    }

    @GetMapping
    public List<GameSummary> list(@RequestParam(defaultValue = "false") boolean includeArchived) {
        return games.list(includeArchived);
    }

    @GetMapping("/{id}")
    public Game get(@PathVariable String id) {
        return games.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Game create(@Valid @RequestBody GameRequest req) {
        return games.create(req);
    }

    @PutMapping("/{id}")
    public Game update(@PathVariable String id, @Valid @RequestBody GameRequest req) {
        return games.update(id, req);
    }

    @DeleteMapping("/{id}")
    public DeleteResult delete(@PathVariable String id) {
        return games.delete(id);
    }

    /** {@code ?players=a,b} keeps only matches played by exactly those players. */
    @GetMapping("/{id}/matches")
    public List<Match> matches(@PathVariable String id, @RequestParam(required = false) Set<String> players) {
        return matches.listForGame(id, players);
    }

    @PostMapping("/{id}/matches")
    @ResponseStatus(HttpStatus.CREATED)
    public Match logMatch(@PathVariable String id, @Valid @RequestBody MatchRequest req) {
        return matches.create(id, req);
    }

    /** {@code ?players=a,b} counts only matches played by exactly those players (head-to-head). */
    @GetMapping("/{id}/leaderboard")
    public List<LeaderboardRow> leaderboard(@PathVariable String id,
                                            @RequestParam(required = false) Set<String> players) {
        return stats.leaderboard(id, players);
    }
}
