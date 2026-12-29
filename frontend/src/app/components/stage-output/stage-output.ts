import { Component, computed, inject, input } from '@angular/core';
import { StepViewState } from '../../core/models/api.models';
import { RUN_VIEW } from '../../core/state/run-view';
import { formatSeconds, lineCount, statusLabel } from '../../core/utils/formatters';
import { outputKind } from '../../core/utils/output-kind';

/**
 * Output panel of a single stage: header metrics, copy action and streamed output.
 * Prose stages (by agent, see `OUTPUT_KIND_BY_AGENT`) render as wrapped text; the rest as code.
 */
@Component({
  selector: 'article[app-stage-output]',
  templateUrl: './stage-output.html',
  styleUrl: './stage-output.css',
  host: {
    class: 'output-panel',
    '[attr.data-status]': 'step().status',
    '[attr.data-output-kind]': 'kind()',
  },
})
export class StageOutput {
  readonly view = inject(RUN_VIEW);
  readonly step = input.required<StepViewState>();
  readonly index = input.required<number>();
  readonly kind = computed(() => outputKind(this.step().agentId));
  readonly formatSeconds = formatSeconds;
  readonly lineCount = lineCount;
  readonly statusLabel = statusLabel;
}
