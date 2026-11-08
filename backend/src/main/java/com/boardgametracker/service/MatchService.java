package com.boardgametracker.service;

import com.boardgametracker.model.Game;
import com.boardgametracker.model.Match;
import com.boardgametracker.model.Participant;
import com.boardgametracker.model.Player;
import com.boardgametracker.model.Scoring;
import com.boardgametracker.model.StatDefinition;
import com.boardgametracker.storage.Store;
import com.boardgametracker.web.dto.Dtos.MatchRequest;
import com.boardgametracker.web.dto.Dtos.ParticipantRequest;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class MatchService {

    private static final Comparator<Match> NEWEST_FIRST =
            Comparator.comparing(Match::playedAt).reversed();

    private final Store<Match> matches;
    private final Store<Player> players;
    private final GameService gameService;

    public MatchService(Store<Match> matches, Store<Player> players, GameService gameService) {
        this.matches = matches;
        this.players = players;
        this.gameService = gameService;
    }

    /**
     * Matches of a game, newest first. When {@code exactPlayers} is non-empty, only matches whose
     * participants are exactly that set of players (no one missing, no one extra) are returned.
     */
    public List<Match> listForGame(String gameId, Set<String> exactPlayers) {
        gameService.get(gameId);
        return matches.findAll().stream()
                .filter(m -> m.gameId().equals(gameId))
                .filter(m -> hasExactLineup(m, exactPlayers))
                .sorted(NEWEST_FIRST)
                .toList();
    }

    /** True when the filter is empty, or the match's players are exactly {@code players}. */
    public static boolean hasExactLineup(Match match, Set<String> players) {
        if (players == null || players.isEmpty()) {
            return true;
        }
        if (match.participants().size() != players.size()) {
            return false;
        }
        return match.participants().stream().allMatch(p -> players.contains(p.playerId()));
    }

    public List<Match> recent(int limit) {
        return matches.findAll().stream().sorted(NEWEST_FIRST).limit(Math.max(limit, 0)).toList();
    }

    public Match get(String id) {
        return matches.findById(id).orElseThrow(() -> Errors.notFound("Match", id));
    }

    public Match create(String gameId, MatchRequest req) {
        Game game = gameService.get(gameId);
        if (game.archived()) {
            throw Errors.badRequest("Game '" + game.name() + "' is archived");
        }
        return matches.save(build(UUID.randomUUID().toString(), game, req));
    }

    public Match update(String id, MatchRequest req) {
        Match existing = get(id);
        return matches.save(build(id, gameService.get(existing.gameId()), req));
    }

    public void delete(String id) {
        get(id);
        matches.delete(id);
    }

    private Match build(String id, Game game, MatchRequest req) {
        List<ParticipantRequest> reqs = req.participants();
        Set<String> seen = new HashSet<>();
        for (ParticipantRequest p : reqs) {
            if (!seen.add(p.playerId())) {
                throw Errors.badRequest("A player can only appear once per match");
            }
            if (players.findById(p.playerId()).isEmpty()) {
                throw Errors.badRequest("Unknown player: " + p.playerId());
            }
        }
        int count = reqs.size();
        if (game.minPlayers() != null && count < game.minPlayers()) {
            throw Errors.badRequest(game.name() + " needs at least " + game.minPlayers() + " players");
        }
        if (game.maxPlayers() != null && count > game.maxPlayers()) {
            throw Errors.badRequest(game.name() + " allows at most " + game.maxPlayers() + " players");
        }
        validateScores(game, reqs);
        LocalDateTime playedAt = req.playedAt() != null
                ? req.playedAt()
                : LocalDateTime.now().truncatedTo(ChronoUnit.MINUTES);
        String notes = req.notes() == null || req.notes().isBlank() ? null : req.notes().trim();
        List<Participant> participants = reqs.stream()
                .map(p -> new Participant(p.playerId(), p.winner(), p.stats()))
                .toList();
        return new Match(id, game.id(), playedAt, notes, participants, req.stats());
    }

    /**
     * Stat values must belong to the game's sheet and be numbers. If the game decides winners by
     * score and the match has scores, the winners must be the top total, or, on a tie, a non-empty
     * subset of the tied players (chosen by the game's tiebreaker). Matches logged without scores
     * keep hand-picked winners.
     */
    private static void validateScores(Game game, List<ParticipantRequest> reqs) {
        Map<String, StatDefinition> defs = new HashMap<>();
        game.statDefinitions().forEach(d -> defs.put(d.key(), d));
        for (ParticipantRequest p : reqs) {
            if (p.stats() == null) {
                continue;
            }
            p.stats().forEach((key, value) -> {
                StatDefinition def = defs.get(key);
                if (def == null) {
                    throw Errors.badRequest(game.name() + " has no stat '" + key + "'");
                }
                if (value != null && def.type() == StatDefinition.Type.NUMBER
                        && !(value instanceof Number n && Double.isFinite(n.doubleValue()))) {
                    throw Errors.badRequest(def.label() + " must be a number");
                }
            });
        }

        List<Map<String, Object>> stats = reqs.stream()
                .map(p -> p.stats() == null ? Map.<String, Object>of() : p.stats())
                .toList();
        if (!Scoring.decidesWinners(game) || !Scoring.hasScores(game, stats)) {
            return;
        }
        double best = stats.stream().mapToDouble(s -> Scoring.total(game, s))
                .reduce((a, b) -> Scoring.better(game, a, b) ? a : b).orElseThrow();
        Set<String> tied = new HashSet<>();
        for (int i = 0; i < reqs.size(); i++) {
            if (Scoring.total(game, stats.get(i)) == best) {
                tied.add(reqs.get(i).playerId());
            }
        }
        List<String> winners = reqs.stream().filter(ParticipantRequest::winner).map(ParticipantRequest::playerId).toList();
        if (winners.isEmpty()) {
            throw Errors.badRequest("Pick at least one winner");
        }
        if (!tied.containsAll(winners)) {
            throw Errors.badRequest(tied.size() == 1
                    ? "The winner must be the player with the best total"
                    : "Winners must be among the players tied for the best total");
        }
    }
}
