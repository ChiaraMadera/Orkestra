import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HistoryStore } from '../../core/state/history.store';
import { RunStore } from '../../core/state/run.store';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { CLOCK } from '../../core/utils/clock';
import { formatSeconds } from '../../core/utils/formatters';
import {
  agentTargetId,
  formatAxisTick,
  layoutStages,
  percentOf,
  ScaleDomain,
  scaleDomain,
  stageMedians,
} from '../../core/utils/latency';
import { describeBar, isStageOpen, medianText, runPhase, stageTone } from '../../core/utils/stage-row';
import { StageRow, StageSection } from '../stage-section/stage-section';

/** Live clock refresh while a stage is running. */
const TICK_MS = 250;
/** Intervals of the shared time axis (the column is about 880px wide). */
const AXIS_INTERVALS = 5;

/**
 * The run of the Workbench column (S10, T10a, artboard 01): a header line per state (Reposo,
 * Ejecutando, Completada, Error), the shared time axis once, and one section per stage. It reads the
 * live run from {@link WorkbenchStore} (the run detail page keeps its own waterfall). Which stages are
 * open follows `isStageOpen`; the user's toggles are kept until a new run starts or the target changes.
 * The math lives in `core/utils/latency.ts` and `core/utils/stage-row.ts`.
 */
@Component({
  selector: 'section[app-run-column]',
  imports: [RouterLink, StageSection],
  templateUrl: './run-column.html',
  styleUrl: './run-column.css',
  host: { class: 'run-column', 'aria-labelledby': 'run-heading' },
})
export class RunColumn {
  readonly store = inject(WorkbenchStore);
  readonly run = inject(RunStore);
  readonly history = inject(HistoryStore);
  readonly #clock = inject(CLOCK);
  readonly #now = signal(0);
  /** Stages the user opened (`true`) or folded (`false`) by hand, by `stepId`. */
  readonly #overrides = signal<Record<string, boolean>>({});

  readonly percentOf = percentOf;

  constructor() {
    effect((onCleanup) => {
      if (!this.run.isRunning() || this.run.runningStepStartedAt() === null) {
        return;
      }
      this.#now.set(this.#clock());
      const timer = setInterval(() => this.#now.set(this.#clock()), TICK_MS);
      onCleanup(() => clearInterval(timer));
    });
    // A new run, or another pipeline or agent, starts from the default open/folded stages.
    effect(() => {
      if (this.run.isRunning()) {
        untracked(() => this.#overrides.set({}));
      }
    });
    effect(() => {
      this.store.targetId();
      untracked(() => this.#overrides.set({}));
    });
  }

  readonly phase = computed(() => runPhase(this.run.isRunning(), this.run.runStatus(), this.run.steps()));

  readonly listLabel = computed(() =>
    this.store.targetId().startsWith(agentTargetId('')) ? 'Agent stage' : 'Pipeline stages',
  );

  readonly medians = computed(() =>
    stageMedians(this.history.runs(), this.store.targetId(), this.run.steps(), this.run.activeRunId()),
  );

  readonly hasMedian = computed(() => this.medians().some((m) => m.medianMs !== null));

  /** Pending stages are projected before and during a run, not after it ended. */
  readonly projectPending = computed(() => this.phase() === 'running' || this.phase() === 'idle');

  readonly #runningIndex = computed(() => this.run.steps().findIndex((s) => s.status === 'RUNNING'));

  readonly #elapsedMs = computed(() => {
    const startedAt = this.run.runningStepStartedAt();
    if (this.#runningIndex() < 0 || startedAt === null) {
      return null;
    }
    return Math.max(0, this.#now() - startedAt);
  });

  readonly #layout = computed(() => {
    const medians = this.medians();
    return layoutStages(
      this.run.steps().map((step, i) => ({
        status: step.status,
        durationMs: step.durationMs,
        medianMs: medians[i]?.medianMs ?? null,
      })),
      { runningElapsedMs: this.#elapsedMs(), projectPending: this.projectPending() },
    );
  });

  /** Time since the run started, at the right edge of the running bar ("ahora"); `null` when no stage runs. */
  readonly nowMs = computed(() => {
    const layout = this.#layout()[this.#runningIndex()];
    return layout ? layout.startMs + (layout.barMs ?? 0) : null;
  });

  /** Where the measured stages end: the run's duration when the backend did not report a total. */
  readonly #measuredMs = computed(() =>
    Math.max(0, ...this.#layout().map((l) => (l.barMs === null ? 0 : l.startMs + l.barMs))),
  );

  readonly domain = computed(() =>
    scaleDomain(Math.max(0, this.nowMs() ?? 0, ...this.#layout().map((l) => l.endMs)), AXIS_INTERVALS),
  );

  readonly rows = computed<StageRow[]>(() => {
    const layout = this.#layout();
    const medians = this.medians();
    const steps = this.run.steps();
    const overrides = this.#overrides();
    const project = this.projectPending();
    const completed = this.phase() === 'completed';
    return steps.map((step, index) => {
      const tone = stageTone(step.status, project);
      return {
        step,
        index,
        tone,
        layout: layout[index],
        median: medians[index],
        barText: describeBar(step.status, layout[index], medians[index], project),
        medianText: medianText(medians[index]),
        open: isStageOpen(tone, overrides[step.stepId], index === steps.length - 1, completed),
      };
    });
  });

  /** Name of the stage the header names: the running one, or the one that failed. */
  readonly #runningName = computed(() => this.run.steps().find((s) => s.status === 'RUNNING')?.displayName ?? null);
  readonly #failedName = computed(() => this.run.steps().find((s) => s.status === 'FAILED')?.displayName ?? null);

  /** Total shown for an ended run: the reported duration, else where the measured stages end. */
  readonly #totalMs = computed(() => this.run.totalDurationMs() ?? (this.#measuredMs() > 0 ? this.#measuredMs() : null));

  readonly title = computed(() => {
    switch (this.phase()) {
      case 'running':
        return this.#runningName() ? `Running ${this.#runningName()}` : 'Running';
      case 'completed':
        return `Completed in ${formatSeconds(this.#totalMs())}`;
      case 'failed':
        return this.#failedName() ? `Error in ${this.#failedName()}` : 'Error';
      case 'cancelled':
        return 'Cancelled';
      case 'incomplete':
        return 'No final result';
      default:
        return this.listLabel();
    }
  });

  /** Elapsed time at the right of the header: moving while running, the total once it failed or was cancelled. */
  readonly time = computed(() => {
    switch (this.phase()) {
      case 'running':
        return this.nowMs() === null ? null : formatSeconds(this.nowMs());
      case 'failed':
      case 'cancelled':
      case 'incomplete':
        return this.#totalMs() === null ? null : formatSeconds(this.#totalMs());
      default:
        return null;
    }
  });

  readonly glyph = computed(() => {
    switch (this.phase()) {
      case 'running':
        return '●';
      case 'completed':
        return '✓';
      case 'failed':
        return '✕';
      case 'cancelled':
        return '■';
      case 'incomplete':
        return '○';
      default:
        return null;
    }
  });

  /** Axis label: the unit only on the last tick ("0  5  10 … 25 s"), as in the artboard. */
  tickLabel(tick: number, domain: ScaleDomain, last: boolean): string {
    const label = formatAxisTick(tick, domain);
    return last ? label : label.replace(/ (ms|s)$/, '');
  }

  toggle(row: StageRow): void {
    this.#overrides.update((current) => ({ ...current, [row.step.stepId]: !row.open }));
  }
}
