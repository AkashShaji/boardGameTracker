package com.boardgametracker.model;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** One play of a game. Any number of participants may be winners (ties), including none. */
public record Match(
        String id,
        String gameId,
        LocalDateTime playedAt,
        String notes,
        List<Participant> participants,
        Map<String, Object> stats) implements Identifiable {

    public Match {
        participants = participants == null ? List.of() : List.copyOf(participants);
        stats = withoutNulls(stats);
    }

    /** Immutable copy that drops null values (Map.copyOf rejects them). */
    static Map<String, Object> withoutNulls(Map<String, Object> map) {
        if (map == null) {
            return Map.of();
        }
        return Map.copyOf(map.entrySet().stream()
                .filter(e -> e.getKey() != null && e.getValue() != null)
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue)));
    }
}
