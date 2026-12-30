package org.example.api.web;

import org.example.api.persistence.RunHistoryService;
import org.example.api.web.ApiDtos.RunDetailDto;
import org.example.api.web.ApiDtos.RunSummaryDto;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/**
 * Consulta el historial persistido de ejecuciones y el detalle de métricas por paso.
 */
@RestController
@RequestMapping("/api/runs")
public class RunController {

    private final RunHistoryService runHistoryService;

    public RunController(RunHistoryService runHistoryService) {
        this.runHistoryService = runHistoryService;
    }

    private static final int MAX_LIMIT = 1000;

    @GetMapping
    public List<RunSummaryDto> listRuns(@RequestParam(defaultValue = "500") String limit) {
        return runHistoryService.listRecent(parseLimit(limit));
    }

    private static int parseLimit(String raw) {
        try {
            int value = Integer.parseInt(raw.trim());
            if (value >= 1 && value <= MAX_LIMIT) {
                return value;
            }
        } catch (NumberFormatException ignored) {
            // falls through to the 400 below
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "The 'limit' parameter must be between 1 and " + MAX_LIMIT);
    }

    @GetMapping("/{id}")
    public RunDetailDto getRun(@PathVariable String id) {
        return runHistoryService.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Run not found: " + id));
    }
}
