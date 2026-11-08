package com.boardgametracker.web;

import com.boardgametracker.service.ScoreTemplates;
import com.boardgametracker.web.dto.Dtos.ScoreTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/score-templates")
public class ScoreTemplateController {

    private final ScoreTemplates templates;

    public ScoreTemplateController(ScoreTemplates templates) {
        this.templates = templates;
    }

    @GetMapping
    public List<ScoreTemplate> list() {
        return templates.all();
    }
}
