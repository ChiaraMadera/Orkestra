package org.example.api.web;

import org.example.api.persistence.RunHistoryService;
import org.example.api.web.ApiDtos.RunDetailDto;
import org.example.api.web.ApiDtos.RunSummaryDto;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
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

    @GetMapping
    public List<RunSummaryDto> listRuns() {
        return runHistoryService.listRecent();
    }

    @GetMapping("/{id}")
    public RunDetailDto getRun(@PathVariable String id) {
        return runHistoryService.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ejecución no encontrada: " + id));
    }
}
