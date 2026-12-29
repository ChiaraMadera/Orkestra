import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BandView, MODEL_SLOTS, ObservatoryModel, Period } from '../../core/utils/observatory';
import { ModelGlyph } from '../observatory-bands/model-glyph';

export interface PipelineOption {
  id: string;
  name: string;
}

export interface VisibilityChange {
  model: string;
  visible: boolean;
}

export const PERIOD_OPTIONS: readonly { value: Period; label: string }[] = [
  { value: '7d', label: '7 días' },
  { value: '30d', label: '30 días' },
  { value: 'all', label: 'Todo' },
];

/**
 * The toolbar's controls (the `h1` lives in the page): the pipeline and period selects, the inline
 * model legend (a checkbox per model drawn with its shape and hue, and its name; the selected one is
 * underlined in amber) and the segmented toggle "Por modelo | En el tiempo". The select labels are
 * visually hidden (the control says what it is).
 */
@Component({
  selector: 'app-observatory-filters',
  imports: [ModelGlyph],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-filters.html',
  styleUrl: './observatory-filters.css',
})
export class ObservatoryFilters {
  readonly pipelines = input.required<readonly PipelineOption[]>();
  readonly pipelineId = input.required<string>();
  readonly period = input.required<Period>();
  readonly models = input.required<readonly ObservatoryModel[]>();
  readonly hidden = input.required<ReadonlySet<string>>();
  readonly selectedModel = input<string | null>(null);
  readonly view = input.required<BandView>();
  readonly pipelineChange = output<string>();
  readonly periodChange = output<Period>();
  readonly visibility = output<VisibilityChange>();
  readonly modelToggle = output<string>();
  readonly viewChange = output<BandView>();
  readonly periods = PERIOD_OPTIONS;

  slot(model: ObservatoryModel): number {
    return model.index % MODEL_SLOTS;
  }

  onPipeline(event: Event): void {
    this.pipelineChange.emit((event.target as HTMLSelectElement).value);
  }

  onPeriod(event: Event): void {
    this.periodChange.emit((event.target as HTMLSelectElement).value as Period);
  }

  onVisible(model: string, event: Event): void {
    this.visibility.emit({ model, visible: (event.target as HTMLInputElement).checked });
  }
}
