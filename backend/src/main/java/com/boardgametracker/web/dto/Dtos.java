package com.boardgametracker.web.dto;

import com.boardgametracker.model.Game;
import com.boardgametracker.model.StatDefinition;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** Request and response shapes for the REST API. */
public final class Dtos {

    private Dtos() {
    }

    // ---- requests ----

    public record PlayerRequest(@NotBlank @Size(max = 60) String name, Boolean archived) {
    }

    /**
     * On update, a null {@code statDefinitions}, {@code winCondition} or {@code tiebreaker} keeps the
     * current value, so simple edits (rename, archive) don't need to resend the score sheet.
     */
    public record GameRequest(
            @NotBlank @Size(max = 100) String name,
            @Min(1) Integer minPlayers,
            @Min(1) Integer maxPlayers,
            Boolean archived,
            @Size(max = 30) List<StatDefinition> statDefinitions,
            Game.WinCondition winCondition,
            @Size(max = 200) String tiebreaker) {

        /** Convenience for name/size-only requests. */
        public GameRequest(String name, Integer minPlayers, Integer maxPlayers, Boolean archived) {
            this(name, minPlayers, maxPlayers, archived, null, null, null);
        }
    }

    /** A built-in score sheet (e.g. Wingspan) that can be applied to a game. */
    public record ScoreTemplate(
            String name,
            Game.WinCondition winCondition,
            String tiebreaker,
            List<StatDefinition> statDefinitions) {
    }

    public record ParticipantRequest(@NotBlank String playerId, boolean winner, Map<String, Object> stats) {
    }

    public record MatchRequest(
            LocalDateTime playedAt,
            @Size(max = 1000) String notes,
            @NotEmpty @Valid List<ParticipantRequest> participants,
            Map<String, Object> stats) {
    }

    // ---- responses ----

    /** "deleted" when nothing referenced the item, "archived" when history still points at it. */
    public record DeleteResult(String result) {
    }

    public record GameSummary(@JsonUnwrapped Game game, int matchCount, LocalDateTime lastPlayedAt) {
    }

    /** {@code averageScore}/{@code bestScore} are null unless the player has scored matches. */
    public record LeaderboardRow(
            String playerId,
            String playerName,
            int plays,
            int wins,
            int sharedWins,
            double winRate,
            LocalDateTime lastPlayedAt,
            Double averageScore,
            Double bestScore) {
    }

    public record PlayerGameStats(
            String gameId,
            String gameName,
            int plays,
            int wins,
            int sharedWins,
            double winRate,
            LocalDateTime lastPlayedAt) {
    }

    public record PlayerStats(
            String playerId,
            String playerName,
            int plays,
            int wins,
            int sharedWins,
            double winRate,
            List<PlayerGameStats> games) {
    }
}
