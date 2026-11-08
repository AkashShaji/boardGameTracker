package com.boardgametracker.model;

import java.time.Instant;

/** A player. Players are global: the same player can appear in matches of any game. */
public record Player(String id, String name, Instant createdAt, boolean archived) implements Identifiable {
}
