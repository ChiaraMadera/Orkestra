import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Period } from '../../core/utils/observatory';

export interface PipelineOption {
  id: string;
  name: string;
}

export const PERIOD_OPTIONS: readonly { value: Period; label: string }[] = [
  { value: '7d', label: 'Últimos 7 días' },
  { value: '30d', label: 'Últimos 30 días' },
  { value: 'all', label: 'Todo el historial' },
];

/**
 * The chart header's controls: the pipeline and the period, plus the observation count. The labels
 * are visually hidden (the control says what it is); the count has an accessible name.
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
  /** Observations in the chart; `null` while there is no data (shown as "—"). */
  readonly count = input<number | null>(null);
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
