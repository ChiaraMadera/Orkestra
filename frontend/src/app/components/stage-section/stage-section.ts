import { Component, computed, inject, input, output } from '@angular/core';
import { StepViewState } from '../../core/models/api.models';
import { RunStore } from '../../core/state/run.store';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { formatSeconds } from '../../core/utils/formatters';
import { ScaleDomain, StageLayout, StageMedian, percentOf } from '../../core/utils/latency';
import { outputKind } from '../../core/utils/output-kind';
import { STAGE_GLYPH, STAGE_WORD, StageTone } from '../../core/utils/stage-row';

/** Everything a stage section shows, computed once by the run column. */
export interface StageRow {
  step: StepViewState;
  index: number;
  tone: StageTone;
  layout: StageLayout;
  median: StageMedian;
  /** Text equivalent of the bar for assistive technology. */
  barText: string;
  /** Median of previous runs, shown on hover (`title` of the bar). */
  medianText: string;
  /** The stage shows its full output (otherwise a two-line preview). */
  open: boolean;
}

/**
 * One stage of the Workbench column (S10, T10a, artboard 01): a disclosure row (chevron, status
 * glyph and name, a bar on the shared time axis, duration, status word) and under it the stage
 * output: a short preview when folded, the full streamed output when open, an amber left border
 * for the running stage. A stage that has not started is a plain row (nothing to disclose) with an
 * outlined bar at its predicted position. The glyph is decoration: the status word is the text.
 */
@Component({
  selector: 'li[app-stage-section]',
  templateUrl: './stage-section.html',
  styleUrl: './stage-section.css',
  host: { class: 'stage', '[attr.data-tone]': 'row().tone' },
})
export class StageSection {
  readonly store = inject(WorkbenchStore);
  readonly run = inject(RunStore);

  readonly row = input.required<StageRow>();
  /** Shared time axis; `null` while there is nothing to scale. */
  readonly domain = input<ScaleDomain | null>(null);
  /** The user asked to open or fold this stage. */
  readonly toggled = output<void>();

  readonly glyph = computed(() => STAGE_GLYPH[this.row().tone]);
  readonly word = computed(() => STAGE_WORD[this.row().tone]);
  /** A stage that has not started has no output to disclose. */
  readonly canToggle = computed(() => this.row().tone !== 'pend' && this.row().tone !== 'skip');
  readonly outId = computed(() => `stage-out-${this.row().step.stepId}`);
  readonly kind = computed(() => outputKind(this.row().step.agentId));
  readonly time = computed(() => {
    const { tone, layout } = this.row();
    return tone === 'pend' || tone === 'skip' ? '—' : formatSeconds(layout.barMs);
  });
  readonly percentOf = percentOf;
}
