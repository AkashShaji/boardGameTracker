package com.boardgametracker.storage;

import com.boardgametracker.model.Game;
import com.boardgametracker.model.Match;
import com.boardgametracker.model.Player;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.json.JsonMapper;

import java.nio.file.Path;

@Configuration
public class StorageConfig {

    private final Path dataDir;
    private final JsonMapper mapper;

    public StorageConfig(@Value("${app.data-dir}") String dataDir, JsonMapper mapper) {
        this.dataDir = Path.of(dataDir);
        this.mapper = mapper;
    }

    @Bean
    public Store<Player> playerStore() {
        return new JsonFileStore<>(dataDir.resolve("players.json"), Player.class, mapper);
    }

    @Bean
    public Store<Game> gameStore() {
        return new JsonFileStore<>(dataDir.resolve("games.json"), Game.class, mapper);
    }

    @Bean
    public Store<Match> matchStore() {
        return new JsonFileStore<>(dataDir.resolve("matches.json"), Match.class, mapper);
    }
}
