import { Component, computed, inject, input } from '@angular/core';
import { StepViewState } from '../../core/models/api.models';
import { RUN_VIEW } from '../../core/state/run-view';
import { formatSeconds, lineCount, statusLabel } from '../../core/utils/formatters';
import { outputKind } from '../../core/utils/output-kind';

/**
 * Output panel of a single stage: name, duration, status, copy action and streamed output. The
 * agent id and the line count are in the name's `title`.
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
  /** Agent id and, when there is output, its line count (S8: out of the visible header). */
  readonly detailTitle = computed(() => {
    const { agentId, output } = this.step();
    return output ? `${agentId} · ${lineCount(output)} líneas` : agentId;
  });
  /** Text of a stage with no output: waiting only for a pending stage of a live run. */
  readonly idleText = computed(() =>
    this.step().status === 'PENDING' && this.view.runStatus() === null
      ? 'Esperando la etapa anterior'
      : 'Sin salida',
  );
  readonly formatSeconds = formatSeconds;
  readonly lineCount = lineCount;
  readonly statusLabel = statusLabel;
}
