package com.boardgametracker.model;

import java.util.Map;

/** A player's seat in one match. {@code stats} holds custom stat values keyed by StatDefinition key. */
public record Participant(String playerId, boolean winner, Map<String, Object> stats) {

    public Participant {
        stats = Match.withoutNulls(stats);
    }
}
