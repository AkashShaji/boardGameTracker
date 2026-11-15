package com.boardgametracker.web;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Serves the bundled React app for client-side routes (e.g. /games/abc) so a refresh
 * or a bookmarked link doesn't 404. Keep this list in sync with the routes in frontend/src/App.tsx.
 */
@Controller
public class SpaController {

    @GetMapping({"/games", "/games/{id}", "/players", "/players/{id}", "/log", "/matches/{id}/edit"})
    public String index() {
        return "forward:/index.html";
    }
}
