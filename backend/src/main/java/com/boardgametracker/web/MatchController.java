package com.boardgametracker.web;

import com.boardgametracker.model.Match;
import com.boardgametracker.service.MatchService;
import com.boardgametracker.web.dto.Dtos.MatchRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/matches")
public class MatchController {

    private final MatchService matches;

    public MatchController(MatchService matches) {
        this.matches = matches;
    }

    /** Most recent matches across all games. */
    @GetMapping
    public List<Match> recent(@RequestParam(defaultValue = "10") int limit) {
        return matches.recent(limit);
    }

    @GetMapping("/{id}")
    public Match get(@PathVariable String id) {
        return matches.get(id);
    }

    @PutMapping("/{id}")
    public Match update(@PathVariable String id, @Valid @RequestBody MatchRequest req) {
        return matches.update(id, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String id) {
        matches.delete(id);
    }
}
