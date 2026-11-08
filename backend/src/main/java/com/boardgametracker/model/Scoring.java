package com.boardgametracker.model;

import java.util.List;
import java.util.Map;

/** Score-sheet helpers. Kept outside the records so Jackson doesn't serialize them as properties. */
public final class Scoring {

    private Scoring() {
    }

    /** The game's score categories: NUMBER stats with PLAYER scope, in sheet order. */
    public static List<StatDefinition> categories(Game game) {
        return game.statDefinitions().stream()
                .filter(d -> d.type() == StatDefinition.Type.NUMBER && d.scope() == StatDefinition.Scope.PLAYER)
                .toList();
    }

    /** True when winners are derived from totals (the game has a score sheet and a score-based win condition). */
    public static boolean decidesWinners(Game game) {
        return game.winCondition() != Game.WinCondition.MANUAL && !categories(game).isEmpty();
    }

    /** True when any participant has a value for any score category. */
    public static boolean hasScores(Game game, List<Map<String, Object>> statsPerPlayer) {
        List<StatDefinition> cats = categories(game);
        return statsPerPlayer.stream().anyMatch(s -> cats.stream().anyMatch(c -> s.get(c.key()) instanceof Number));
    }

    /** Sum of the score categories; a missing value counts as 0. */
    public static double total(Game game, Map<String, Object> stats) {
        double sum = 0;
        for (StatDefinition c : categories(game)) {
            if (stats.get(c.key()) instanceof Number n) {
                sum += n.doubleValue();
            }
        }
        return sum;
    }

    /** Total for a participant, or null if the match was logged without scores. */
    public static Double totalOrNull(Game game, Match match, Participant p) {
        boolean scored = hasScores(game, match.participants().stream().map(Participant::stats).toList());
        return scored ? total(game, p.stats()) : null;
    }

    /** True when {@code a} beats {@code b} under the game's win condition. */
    public static boolean better(Game game, double a, double b) {
        return game.winCondition() == Game.WinCondition.LOWEST_SCORE ? a < b : a > b;
    }
}
