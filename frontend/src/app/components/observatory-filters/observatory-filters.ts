import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Period } from '../../core/utils/observatory';

export interface PipelineOption {
  id: string;
  /** Display name of the pipeline (kept as the option's `title`). */
  name: string;
  /** What the select shows: the stages as a path ("Código → Tests → Review"). */
  label: string;
}

export const PERIOD_OPTIONS: readonly { value: Period; label: string }[] = [
  { value: '7d', label: 'últimos 7 días' },
  { value: '30d', label: 'últimos 30 días' },
  { value: 'all', label: 'todo el historial' },
];

/**
 * The filters as one editable sentence ("Código → Tests → Review ▾ · últimos 30 días ▾"): two real
 * selects drawn as quiet underlined text, each with a visually hidden label.
 */
@Component({
  selector: 'app-observatory-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-filters.html',
  styleUrl: './observatory-filters.css',
})
export class ObservatoryFilters {
  readonly pipelines = input.required<readonly PipelineOption[]>();
  readonly pipelineId = input.required<string>();
  readonly period = input.required<Period>();
  readonly pipelineChange = output<string>();
  readonly periodChange = output<Period>();
  readonly periods = PERIOD_OPTIONS;

  onPipeline(event: Event): void {
    this.pipelineChange.emit((event.target as HTMLSelectElement).value);
  }

  onPeriod(event: Event): void {
    this.periodChange.emit((event.target as HTMLSelectElement).value as Period);
  }
}
