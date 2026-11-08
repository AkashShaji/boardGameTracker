package com.boardgametracker;

import com.boardgametracker.model.Game;
import com.boardgametracker.model.Match;
import com.boardgametracker.model.Player;
import com.boardgametracker.model.StatDefinition;
import com.boardgametracker.service.ScoreTemplates;
import com.boardgametracker.web.dto.Dtos.ScoreTemplate;
import com.boardgametracker.service.GameService;
import com.boardgametracker.service.MatchService;
import com.boardgametracker.service.PlayerService;
import com.boardgametracker.service.StatsService;
import com.boardgametracker.storage.JsonFileStore;
import com.boardgametracker.web.dto.Dtos.GameRequest;
import com.boardgametracker.web.dto.Dtos.LeaderboardRow;
import com.boardgametracker.web.dto.Dtos.MatchRequest;
import com.boardgametracker.web.dto.Dtos.ParticipantRequest;
import com.boardgametracker.web.dto.Dtos.PlayerRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class BackendApplicationTests {

    @TempDir
    Path dir;

    private final JsonMapper mapper = JsonMapper.builder().build();

    private record App(PlayerService players, GameService games, MatchService matches, StatsService stats) {
    }

    private App boot() {
        var playerStore = new JsonFileStore<>(dir.resolve("players.json"), Player.class, mapper);
        var gameStore = new JsonFileStore<>(dir.resolve("games.json"), Game.class, mapper);
        var matchStore = new JsonFileStore<>(dir.resolve("matches.json"), Match.class, mapper);
        var players = new PlayerService(playerStore, matchStore);
        var games = new GameService(gameStore, matchStore);
        var matches = new MatchService(matchStore, playerStore, games);
        return new App(players, games, matches, new StatsService(matchStore, playerStore, gameStore, games, players));
    }

    @Test
    void tiesCountAsWinsForEachWinnerAndDataSurvivesRestart() {
        App app = boot();
        Player ann = app.players().create(new PlayerRequest("Ann", null));
        Player bob = app.players().create(new PlayerRequest("Bob", null));
        Player cy = app.players().create(new PlayerRequest("Cy", null));
        Game catan = app.games().create(new GameRequest("Catan", 3, 4, null));

        app.matches().create(catan.id(), new MatchRequest(LocalDateTime.of(2026, 11, 1, 20, 0), "tie",
                List.of(new ParticipantRequest(ann.id(), true, null),
                        new ParticipantRequest(bob.id(), true, null),
                        new ParticipantRequest(cy.id(), false, null)), null));
        app.matches().create(catan.id(), new MatchRequest(null, null,
                List.of(new ParticipantRequest(ann.id(), true, null),
                        new ParticipantRequest(bob.id(), false, null),
                        new ParticipantRequest(cy.id(), false, null)), null));

        // Reload everything from disk to prove persistence.
        App reloaded = boot();
        List<LeaderboardRow> board = reloaded.stats().leaderboard(catan.id(), null);
        assertEquals("Ann", board.get(0).playerName());
        assertEquals(2, board.get(0).wins());
        assertEquals(1, board.get(0).sharedWins());
        assertEquals(1, board.get(1).wins());
        assertEquals(0.5, board.get(1).winRate());
        assertEquals(0, board.get(2).wins());

        assertEquals(1, reloaded.games().list(false).size());
        assertEquals(2, reloaded.games().list(false).get(0).matchCount());

        // A player with history is archived rather than deleted.
        assertEquals("archived", reloaded.players().delete(cy.id()).result());
        assertTrue(reloaded.players().get(cy.id()).archived());
    }

    @Test
    void exactLineupFilterOnlyCountsMatchesWithExactlyThosePlayers() {
        App app = boot();
        Player ann = app.players().create(new PlayerRequest("Ann", null));
        Player bob = app.players().create(new PlayerRequest("Bob", null));
        Player cy = app.players().create(new PlayerRequest("Cy", null));
        Game chess = app.games().create(new GameRequest("Chess", null, null, null));

        // Ann vs Bob twice (Ann wins both), then a 3-player game Bob wins, then Ann vs Cy.
        app.matches().create(chess.id(), new MatchRequest(null, null, List.of(
                new ParticipantRequest(ann.id(), true, null), new ParticipantRequest(bob.id(), false, null)), null));
        app.matches().create(chess.id(), new MatchRequest(null, null, List.of(
                new ParticipantRequest(bob.id(), false, null), new ParticipantRequest(ann.id(), true, null)), null));
        app.matches().create(chess.id(), new MatchRequest(null, null, List.of(
                new ParticipantRequest(ann.id(), false, null), new ParticipantRequest(bob.id(), true, null),
                new ParticipantRequest(cy.id(), false, null)), null));
        app.matches().create(chess.id(), new MatchRequest(null, null, List.of(
                new ParticipantRequest(ann.id(), false, null), new ParticipantRequest(cy.id(), true, null)), null));

        Set<String> annAndBob = Set.of(ann.id(), bob.id());
        assertEquals(2, app.matches().listForGame(chess.id(), annAndBob).size());

        List<LeaderboardRow> h2h = app.stats().leaderboard(chess.id(), annAndBob);
        assertEquals(2, h2h.size());
        assertEquals("Ann", h2h.get(0).playerName());
        assertEquals(2, h2h.get(0).wins());
        assertEquals(2, h2h.get(0).plays());
        assertEquals(0, h2h.get(1).wins());

        // No filter: every match counts.
        assertEquals(4, app.matches().listForGame(chess.id(), Set.of()).size());
        assertEquals(3, app.stats().leaderboard(chess.id(), null).size());
    }

    private static ParticipantRequest seat(Player p, boolean winner, int birds, int eggs) {
        return new ParticipantRequest(p.id(), winner, Map.of("birds", birds, "eggs", eggs));
    }

    @Test
    void scoreSheetDecidesWinnersAndHandlesTiebreaks() {
        App app = boot();
        Player ann = app.players().create(new PlayerRequest("Ann", null));
        Player bob = app.players().create(new PlayerRequest("Bob", null));
        Player cy = app.players().create(new PlayerRequest("Cy", null));
        ScoreTemplate wingspan = new ScoreTemplates().all().get(0);
        Game game = app.games().create(new GameRequest("Wingspan", 1, 5, null,
                wingspan.statDefinitions(), wingspan.winCondition(), wingspan.tiebreaker()));
        assertEquals(Game.WinCondition.HIGHEST_SCORE, game.winCondition());

        // Ann 50, Bob 40, Cy 30: Ann must be the winner.
        app.matches().create(game.id(), new MatchRequest(null, null,
                List.of(seat(ann, true, 40, 10), seat(bob, false, 30, 10), seat(cy, false, 20, 10)), null));
        assertThrows(ResponseStatusException.class, () -> app.matches().create(game.id(), new MatchRequest(null, null,
                List.of(seat(ann, false, 40, 10), seat(bob, true, 30, 10)), null)));
        assertThrows(ResponseStatusException.class, () -> app.matches().create(game.id(), new MatchRequest(null, null,
                List.of(seat(ann, false, 40, 10), seat(bob, false, 30, 10)), null)));

        // Ann and Bob tie on 60: either (or both) may win via the tiebreaker, Cy may not.
        app.matches().create(game.id(), new MatchRequest(null, null,
                List.of(seat(ann, false, 50, 10), seat(bob, true, 30, 30), seat(cy, false, 10, 10)), null));
        assertThrows(ResponseStatusException.class, () -> app.matches().create(game.id(), new MatchRequest(null, null,
                List.of(seat(ann, false, 50, 10), seat(bob, false, 30, 30), seat(cy, true, 10, 10)), null)));

        // A match logged without scores keeps hand-picked winners.
        app.matches().create(game.id(), new MatchRequest(null, null, List.of(
                new ParticipantRequest(cy.id(), true, null), new ParticipantRequest(ann.id(), false, null)), null));

        // Unknown stat keys and non-numbers are rejected.
        assertThrows(ResponseStatusException.class, () -> app.matches().create(game.id(), new MatchRequest(null, null,
                List.of(new ParticipantRequest(ann.id(), true, Map.of("bogus", 3))), null)));
        assertThrows(ResponseStatusException.class, () -> app.matches().create(game.id(), new MatchRequest(null, null,
                List.of(new ParticipantRequest(ann.id(), true, Map.of("birds", "lots"))), null)));

        // Ann: scored 50 and 60 (unscored match ignored) -> avg 55, best 60.
        LeaderboardRow annRow = app.stats().leaderboard(game.id(), null).stream()
                .filter(r -> r.playerName().equals("Ann")).findFirst().orElseThrow();
        assertEquals(55.0, annRow.averageScore());
        assertEquals(60.0, annRow.bestScore());
        assertEquals(3, annRow.plays());

        // Categories with saved scores can be renamed but not removed.
        List<StatDefinition> withoutEggs = wingspan.statDefinitions().stream()
                .filter(d -> !d.key().equals("eggs")).toList();
        assertThrows(ResponseStatusException.class, () -> app.games().update(game.id(),
                new GameRequest("Wingspan", 1, 5, null, withoutEggs, null, null)));
        List<StatDefinition> withoutNectar = wingspan.statDefinitions().stream()
                .filter(d -> !d.key().equals("nectar")).toList();
        assertEquals(6, app.games().update(game.id(),
                new GameRequest("Wingspan", 1, 5, null, withoutNectar, null, null)).statDefinitions().size());
    }

    @Test
    void rejectsInvalidMatches() {
        App app = boot();
        Player ann = app.players().create(new PlayerRequest("Ann", null));
        Game duel = app.games().create(new GameRequest("Duel", 2, 2, null));

        assertThrows(ResponseStatusException.class, () -> app.matches().create(duel.id(),
                new MatchRequest(null, null, List.of(new ParticipantRequest(ann.id(), true, null)), null)));
        assertThrows(ResponseStatusException.class, () -> app.matches().create(duel.id(),
                new MatchRequest(null, null, List.of(new ParticipantRequest(ann.id(), true, null),
                        new ParticipantRequest(ann.id(), false, null)), null)));
        assertThrows(ResponseStatusException.class, () -> app.players().create(new PlayerRequest("ann", null)));
    }
}
