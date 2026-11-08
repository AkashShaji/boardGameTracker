package com.boardgametracker.model;

import java.time.Instant;
import java.util.List;

/**
 * A board game.
 *
 * <p>{@code statDefinitions} doubles as the game's score sheet: every NUMBER stat with PLAYER scope
 * is a score category (Birds, Eggs, ...) and the categories add up to a player's total.
 * {@code winCondition} says whether winners are picked by hand or derived from the totals;
 * {@code tiebreaker} is a hint shown when the top totals tie (e.g. "Most unused food tokens").
 */
public record Game(
        String id,
        String name,
        Integer minPlayers,
        Integer maxPlayers,
        List<StatDefinition> statDefinitions,
        WinCondition winCondition,
        String tiebreaker,
        Instant createdAt,
        boolean archived) implements Identifiable {

    public enum WinCondition {
        /** Winners are picked by hand. */
        MANUAL,
        /** Highest total score wins. */
        HIGHEST_SCORE,
        /** Lowest total score wins (e.g. golf-style games). */
        LOWEST_SCORE
    }

    public Game {
        statDefinitions = statDefinitions == null ? List.of() : List.copyOf(statDefinitions);
        winCondition = winCondition == null ? WinCondition.MANUAL : winCondition;
    }
}
