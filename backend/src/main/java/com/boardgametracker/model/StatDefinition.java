package com.boardgametracker.model;

/**
 * Declares a custom stat a game tracks. A NUMBER stat with PLAYER scope is a score category:
 * one value per player per match, summed into the player's total.
 */
public record StatDefinition(String key, String label, Type type, Scope scope, Aggregate aggregate) {

    public enum Type { NUMBER, BOOLEAN, TEXT }

    /** PLAYER: one value per participant (a score). MATCH: one value per match (rounds played). */
    public enum Scope { PLAYER, MATCH }

    /** How leaderboards roll the stat up across matches. */
    public enum Aggregate { SUM, AVG, MAX, NONE }

    public StatDefinition {
        type = type == null ? Type.NUMBER : type;
        scope = scope == null ? Scope.PLAYER : scope;
        aggregate = aggregate == null ? Aggregate.SUM : aggregate;
    }

    /** A score category with sensible defaults. */
    public static StatDefinition score(String key, String label) {
        return new StatDefinition(key, label, Type.NUMBER, Scope.PLAYER, Aggregate.SUM);
    }
}
