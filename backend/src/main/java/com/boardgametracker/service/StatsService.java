package com.boardgametracker.service;

import com.boardgametracker.model.Game;
import com.boardgametracker.model.Match;
import com.boardgametracker.model.Participant;
import com.boardgametracker.model.Player;
import com.boardgametracker.model.Scoring;
import com.boardgametracker.storage.Store;
import com.boardgametracker.web.dto.Dtos.LeaderboardRow;
import com.boardgametracker.web.dto.Dtos.PlayerGameStats;
import com.boardgametracker.web.dto.Dtos.PlayerStats;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Stats are computed from matches on every request rather than stored, so they can never
 * drift out of sync. A shared win (more than one winner) counts as a full win for each winner.
 */
@Service
public class StatsService {

    private final Store<Match> matches;
    private final Store<Player> players;
    private final Store<Game> games;
    private final GameService gameService;
    private final PlayerService playerService;

    public StatsService(Store<Match> matches, Store<Player> players, Store<Game> games,
                        GameService gameService, PlayerService playerService) {
        this.matches = matches;
        this.players = players;
        this.games = games;
        this.gameService = gameService;
        this.playerService = playerService;
    }

    /** Mutable accumulator for plays/wins. */
    private static final class Tally {
        int plays;
        int wins;
        int sharedWins;
        LocalDateTime last;

        void add(Match m, Participant p) {
            plays++;
            if (p.winner()) {
                wins++;
                if (m.participants().stream().filter(Participant::winner).count() > 1) {
                    sharedWins++;
                }
            }
            if (last == null || m.playedAt().isAfter(last)) {
                last = m.playedAt();
            }
        }

        double winRate() {
            return plays == 0 ? 0 : (double) wins / plays;
        }

        // Score totals, only for matches logged with a score sheet.
        double scoreSum;
        int scored;
        Double best;

        void addScore(Game game, Double total) {
            if (total == null) {
                return;
            }
            scoreSum += total;
            scored++;
            if (best == null || Scoring.better(game, total, best)) {
                best = total;
            }
        }

        Double average() {
            return scored == 0 ? null : Math.round(scoreSum / scored * 10) / 10.0;
        }
    }

    /**
     * Leaderboard for a game. When {@code exactPlayers} is non-empty, only matches played by exactly
     * that set of players count (a head-to-head view).
     */
    public List<LeaderboardRow> leaderboard(String gameId, Set<String> exactPlayers) {
        Game game = gameService.get(gameId);
        Map<String, Tally> tallies = new LinkedHashMap<>();
        matches.findAll().stream()
                .filter(m -> m.gameId().equals(gameId))
                .filter(m -> MatchService.hasExactLineup(m, exactPlayers))
                .forEach(m -> m.participants().forEach(p -> {
                    Tally t = tallies.computeIfAbsent(p.playerId(), k -> new Tally());
                    t.add(m, p);
                    t.addScore(game, Scoring.totalOrNull(game, m, p));
                }));
        return tallies.entrySet().stream()
                .map(e -> {
                    Tally t = e.getValue();
                    String name = players.findById(e.getKey()).map(Player::name).orElse("(unknown)");
                    return new LeaderboardRow(e.getKey(), name, t.plays, t.wins, t.sharedWins, t.winRate(), t.last,
                            t.average(), t.best);
                })
                .sorted(Comparator.comparingInt(LeaderboardRow::wins).reversed()
                        .thenComparing(Comparator.comparingDouble(LeaderboardRow::winRate).reversed())
                        .thenComparing(LeaderboardRow::playerName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    public PlayerStats playerStats(String playerId) {
        Player player = playerService.get(playerId);
        Tally total = new Tally();
        Map<String, Tally> byGame = new LinkedHashMap<>();
        for (Match m : matches.findAll()) {
            for (Participant p : m.participants()) {
                if (p.playerId().equals(playerId)) {
                    total.add(m, p);
                    byGame.computeIfAbsent(m.gameId(), k -> new Tally()).add(m, p);
                }
            }
        }
        List<PlayerGameStats> perGame = byGame.entrySet().stream()
                .map(e -> {
                    Tally t = e.getValue();
                    String name = games.findById(e.getKey()).map(Game::name).orElse("(unknown)");
                    return new PlayerGameStats(e.getKey(), name, t.plays, t.wins, t.sharedWins, t.winRate(), t.last);
                })
                .sorted(Comparator.comparingInt(PlayerGameStats::plays).reversed()
                        .thenComparing(PlayerGameStats::gameName, String.CASE_INSENSITIVE_ORDER))
                .toList();
        return new PlayerStats(player.id(), player.name(), total.plays, total.wins, total.sharedWins,
                total.winRate(), perGame);
    }
}
