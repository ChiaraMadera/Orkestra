import { Component, ElementRef, afterRenderEffect, computed, inject, signal, viewChild } from '@angular/core';
import { RunStepSummaryDto, RunSummaryDto } from '../../core/models/api.models';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { CLOCK } from '../../core/utils/clock';
import {
  formatDuration,
  formatMs,
  formatShortDate,
  formatTimestamp,
  statusLabel,
} from '../../core/utils/formatters';

/** One history table row: the run plus its stage durations by position (`null` = not available). */
export interface HistoryRow {
  run: RunSummaryDto;
  stages: (RunStepSummaryDto | null)[];
}

/**
 * Saved runs as the console's history table (design 03): one column per stage position with its
 * duration in ms from `RunSummaryDto.steps`, a marked "—" where a run has no such stage or no
 * breakdown, and loading / empty / error states. Each row opens the saved run.
 */
@Component({
  selector: 'aside[app-history-panel]',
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
  readonly formatDuration = formatDuration;
  readonly formatMs = formatMs;
  readonly formatTimestamp = formatTimestamp;
  readonly statusLabel = statusLabel;

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  readonly #resizeTick = signal(0);
  readonly #overflowing = signal(false);
  /** `true` while the table is wider than its scroll region; shows the horizontal-scroll hint. */
  readonly overflowing = this.#overflowing.asReadonly();

  /** Number of stage columns: the most stages any saved run declares or reports. */
  readonly stageColumns = computed(() => {
    let count = 0;
    for (const run of this.store.runs()) {
      count = Math.max(count, run.stepCount ?? 0);
      for (const step of run.steps ?? []) {
        count = Math.max(count, step.stepIndex + 1);
      }
    }
    return Array.from({ length: count }, (_, i) => i);
  });

  readonly rows = computed<HistoryRow[]>(() => {
    const columns = this.stageColumns().length;
    return this.store.runs().map((run) => {
      const stages: (RunStepSummaryDto | null)[] = Array.from({ length: columns }, () => null);
      for (const step of run.steps ?? []) {
        if (step.stepIndex >= 0 && step.stepIndex < columns) {
          stages[step.stepIndex] = step;
        }
      }
      return { run, stages };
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
        this.rows();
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
    void this.store.openHistoryRun(runId);
  }

  shortDate(iso: string): string {
    return formatShortDate(iso, this.clock());
  }

  stageNote(step: RunStepSummaryDto): string {
    return step.status === 'COMPLETED'
      ? step.displayName
      : `${step.displayName} · ${statusLabel(step.status)}`;
  }
}
