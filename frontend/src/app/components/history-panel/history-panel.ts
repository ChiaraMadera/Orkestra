import { Component, ElementRef, afterRenderEffect, computed, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { RunStepSummaryDto, RunSummaryDto } from '../../core/models/api.models';
import { CatalogStore } from '../../core/state/catalog.store';
import { HistoryStore } from '../../core/state/history.store';
import { RunStore } from '../../core/state/run.store';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { CLOCK } from '../../core/utils/clock';
import { formatSeconds, formatShortDate, formatTimestamp, statusLabel } from '../../core/utils/formatters';

/** One stage of a run in the stacked bar: its share of the run's total, in percent. */
export interface HistorySegment {
  step: RunStepSummaryDto;
  percent: number;
  /** Tooltip: stage name and duration (plus the status when it did not complete). */
  title: string;
}

/** One history table row: the run, its stacked-bar segments and their text equivalent. */
export interface HistoryRow {
  run: RunSummaryDto;
  /** Empty when the summary carries no per-stage breakdown. */
  segments: HistorySegment[];
  /** Per-stage detail for assistive technology (the bar itself is hidden from it). */
  detail: string;
  /** The run's target as currently named in the catalog (stored name when unknown). */
  name: string;
}

/** All the runs of one target, named once in a row-group header. */
export interface HistoryGroup {
  key: string;
  name: string;
  /** Stage names joined with arrows (the group header's `title`); empty when unknown. */
  stages: string;
  rows: HistoryRow[];
}

/**
 * Saved runs as the console's history table (design 03, decluttered in S6): the runs of
 * each target grouped under one header ("<name> · <count>", the stage list in a `title`), and per row the date and model, status, a stacked bar with each stage's share of the total, and the total in seconds.
 * The per-stage durations are in the row's accessible text and in the run detail. Loading, empty
 * and error states; each row links to the saved run's own page (`/historial/:id`), which never
 * touches the workbench, so the rows stay available during a run.
 *
 * The host page projects its title (`[history-title]`) into the toolbar row, next to the run count
 * and "Actualizar", and passes its id as `titleId` to name the table's scroll region; other
 * projected content (alerts) goes under that row.
 */
@Component({
  selector: 'section[app-history-panel]',
  imports: [RouterLink],
  templateUrl: './history-panel.html',
  styleUrl: './history-panel.css',
  host: {
    class: 'history-panel',
    'aria-label': 'Run history',
    '[attr.aria-busy]': 'history.loadingHistory() ? "true" : null',
    '(window:resize)': 'onResize()',
  },
})
export class HistoryPanel {
  readonly store = inject(WorkbenchStore);
  readonly run = inject(RunStore);
  readonly history = inject(HistoryStore);
  private readonly catalog = inject(CatalogStore);
  /** Id of the projected title that names the table's scroll region. */
  readonly titleId = input.required<string>();
  private readonly clock = inject(CLOCK);
  private readonly router = inject(Router);
  readonly formatSeconds = formatSeconds;
  readonly formatTimestamp = formatTimestamp;
  readonly statusLabel = statusLabel;

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  readonly #resizeTick = signal(0);
  readonly #overflowing = signal(false);
  /** `true` while the table is wider than its scroll region; fades the clipped edge. */
  readonly overflowing = this.#overflowing.asReadonly();

  readonly groups = computed<HistoryGroup[]>(() => {
    // One group per target (pipelineId, `agent:<id>` for agents), wherever its runs sit in the list.
    // The list is newest first, so groups appear ordered by their latest run and rows keep that order.
    const byTarget = new Map<string, RunSummaryDto[]>();
    for (const run of this.history.runs()) {
      const runs = byTarget.get(run.pipelineId);
      if (runs) {
        runs.push(run);
      } else {
        byTarget.set(run.pipelineId, [run]);
      }
    }
    const groups = Array.from(byTarget, ([key, runs]) => ({ key, name: this.store.runName(runs[0]), runs }));
    return groups.map(({ key, name, runs }) => ({
      key,
      name,
      stages: this.stageList(runs[0]),
      rows: runs.map((run) => this.toRow(run, name)),
    }));
  });

  constructor() {
    afterRenderEffect({
      earlyRead: () => {
        this.#resizeTick();
        this.groups();
        const el = this.scroller()?.nativeElement;
        return !!el && el.scrollWidth - el.clientWidth > 1;
      },
      write: (overflow) => {
        this.#overflowing.set(overflow());
      },
    });
  }

  onResize(): void {
    this.#resizeTick.update((tick) => tick + 1);
  }

  /** Pointer convenience: a click anywhere on the row opens it; the row-header link is the keyboard path. */
  openFromRow(event: MouseEvent, runId: string): void {
    const target = event.target as Element | null;
    if (target?.closest('a, button')) {
      return;
    }
    void this.router.navigate(['/historial', runId]);
  }

  shortDate(iso: string): string {
    return formatShortDate(iso, this.clock());
  }

  /** Stage names of the run's pipeline: the catalog's, else the run's own steps. */
  private stageList(run: RunSummaryDto): string {
    const catalog = this.catalog.pipelines().find((pipeline) => pipeline.id === run.pipelineId);
    const names = catalog
      ? catalog.steps.map((step) => step.displayName)
      : [...(run.steps ?? [])].sort((a, b) => a.stepIndex - b.stepIndex).map((step) => step.displayName);
    return names.join(' → ');
  }

  private toRow(run: RunSummaryDto, name: string): HistoryRow {
    const steps = [...(run.steps ?? [])].sort((a, b) => a.stepIndex - b.stepIndex);
    const sum = steps.reduce((acc, step) => acc + Math.max(0, step.durationMs), 0);
    const whole = Math.max(run.totalDurationMs, sum);
    const segments = steps.map((step) => ({
      step,
      percent: whole > 0 ? (Math.max(0, step.durationMs) / whole) * 100 : 0,
      title: `${step.displayName} · ${formatSeconds(step.durationMs)}${statusSuffix(step, ' · ')}`,
    }));
    const detail = steps
      .map((step) => {
        const status = step.status === 'COMPLETED' ? '' : ` (${statusLabel(step.status)})`;
        return `${step.displayName} ${formatSeconds(step.durationMs)}${status}`;
      })
      .join('; ');
    return { run, segments, detail, name };
  }
}

function statusSuffix(step: RunStepSummaryDto, separator: string): string {
  return step.status === 'COMPLETED' ? '' : `${separator}${statusLabel(step.status)}`;
}
