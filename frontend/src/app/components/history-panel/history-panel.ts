import { Component, ElementRef, afterRenderEffect, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { RunStepSummaryDto, RunSummaryDto } from '../../core/models/api.models';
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
  /** The run's model differs from the group's, so the row shows it. */
  showModel: boolean;
  /** The run's target as currently named in the catalog (stored name when unknown). */
  name: string;
}

/** Consecutive runs of the same target, named once in a row-group header. */
export interface HistoryGroup {
  key: string;
  name: string;
  /** The model most runs of the group used; rows only show theirs when it differs. */
  model: string;
  rows: HistoryRow[];
}

/**
 * Saved runs as the console's history table (design 03, decluttered in S6): consecutive runs of
 * the same target grouped under one name, and per row only what differs: date (and model when it
 * differs), status, a stacked bar with each stage's share of the total, and the total in seconds.
 * The per-stage durations are in the row's accessible text and in the run detail. Loading, empty
 * and error states; each row opens the saved run in the workbench (route `/`).
 */
@Component({
  selector: 'section[app-history-panel]',
  templateUrl: './history-panel.html',
  styleUrl: './history-panel.css',
  host: {
    class: 'history-panel',
    'aria-label': 'Historial de ejecuciones',
    '[attr.aria-busy]': 'store.loadingHistory() ? "true" : null',
    '(window:resize)': 'onResize()',
  },
})
export class HistoryPanel {
  readonly store = inject(WorkbenchStore);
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
    const groups: { key: string; name: string; runs: RunSummaryDto[] }[] = [];
    for (const run of this.store.runs()) {
      const name = this.store.runName(run);
      const last = groups.at(-1);
      if (last && last.name === name) {
        last.runs.push(run);
      } else {
        groups.push({ key: run.id, name, runs: [run] });
      }
    }
    return groups.map(({ key, name, runs }) => {
      const model = mostCommon(runs.map((run) => run.model));
      return { key, name, model, rows: runs.map((run) => this.toRow(run, model, name)) };
    });
  });

  readonly runCountLabel = computed(() => {
    const n = this.store.runs().length;
    return n === 1 ? '1 corrida' : `${n} corridas`;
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

  /** Pointer convenience: a click anywhere on the row opens it; the row-header button is the keyboard path. */
  openFromRow(event: MouseEvent, runId: string): void {
    const target = event.target as Element | null;
    if (target?.closest('button') || this.store.isRunning()) {
      return;
    }
    void this.open(runId);
  }

  /** Loads the saved run into the workbench and shows it there; on failure the alert stays on this page. */
  async open(runId: string): Promise<void> {
    if (await this.store.openHistoryRun(runId)) {
      await this.router.navigateByUrl('/');
    }
  }

  /** Leaves the saved run and goes back to an empty workbench. */
  startNewRun(): void {
    this.store.startNewRun();
    void this.router.navigateByUrl('/');
  }

  shortDate(iso: string): string {
    return formatShortDate(iso, this.clock());
  }

  private toRow(run: RunSummaryDto, groupModel: string, name: string): HistoryRow {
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
    return { run, segments, detail, showModel: run.model !== groupModel, name };
  }
}

function statusSuffix(step: RunStepSummaryDto, separator: string): string {
  return step.status === 'COMPLETED' ? '' : `${separator}${statusLabel(step.status)}`;
}

/** The most frequent value; ties go to the one that appears first. */
function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  let best = values[0] ?? '';
  for (const value of values) {
    const count = (counts.get(value) ?? 0) + 1;
    counts.set(value, count);
    if (count > (counts.get(best) ?? 0)) {
      best = value;
    }
  }
  return best;
}
