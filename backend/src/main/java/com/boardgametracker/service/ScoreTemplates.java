package com.boardgametracker.service;

import com.boardgametracker.model.Game.WinCondition;
import com.boardgametracker.model.StatDefinition;
import com.boardgametracker.web.dto.Dtos.ScoreTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Built-in score sheets. To support another game, add an entry here; the game form offers it
 * when the game's name matches, and it can be applied to any game.
 */
@Component
public class ScoreTemplates {

    private static final List<ScoreTemplate> TEMPLATES = List.of(
            new ScoreTemplate("Wingspan", WinCondition.HIGHEST_SCORE, "Most unused food tokens", List.of(
                    StatDefinition.score("birds", "Birds"),
                    StatDefinition.score("bonus", "Bonus"),
                    StatDefinition.score("goals", "Goals"),
                    StatDefinition.score("eggs", "Eggs"),
                    StatDefinition.score("food", "Food"),
                    StatDefinition.score("tucked", "Tucked"),
                    StatDefinition.score("nectar", "Nectar"))));

    public List<ScoreTemplate> all() {
        return TEMPLATES;
    }
}
