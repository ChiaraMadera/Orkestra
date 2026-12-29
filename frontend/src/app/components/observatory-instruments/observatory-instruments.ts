import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  CellStats,
  MIN_SAMPLES,
  ObservatoryModel,
  formatDuration,
  formatPercent,
} from '../../core/utils/observatory';
import { ModelGlyph } from './model-glyph';

export interface VisibilityChange {
  model: string;
  visible: boolean;
}

interface InstrumentRow {
  model: string;
  index: number;
  selected: boolean;
  visible: boolean;
  n: string;
  median: string;
  rate: string;
}

/**
 * Left panel: one row per model seen in the period, with its shape, a visibility checkbox, the name
 * (a button that selects it), and for the selected stage its n, median and completion rate. A hidden
 * model keeps its numbers (it still counts for "Mejor").
 */
@Component({
  selector: 'app-observatory-instruments',
  imports: [ModelGlyph],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-instruments.html',
  styleUrl: './observatory-instruments.css',
})
export class ObservatoryInstruments {
  readonly models = input.required<readonly ObservatoryModel[]>();
  /** Cells of the selected stage, aligned with `models`. */
  readonly cells = input.required<readonly (CellStats | undefined)[]>();
  readonly selected = input<string | null>(null);
  readonly hidden = input.required<ReadonlySet<string>>();
  readonly select = output<string>();
  readonly visibility = output<VisibilityChange>();

  readonly rows = computed<InstrumentRow[]>(() =>
    this.models().map((m, i) => {
      const cell = this.cells()[i];
      const observed = !!cell && cell.observed > 0;
      return {
        model: m.model,
        index: m.index,
        selected: m.model === this.selected(),
        visible: !this.hidden().has(m.model),
        n: observed ? String(cell.n) : '—',
        median: observed && cell.n >= MIN_SAMPLES ? formatDuration(cell.median) : '—',
        rate: observed ? formatPercent(cell.rate) : '—',
      };
    }),
  );

  onToggle(row: InstrumentRow, event: Event): void {
    this.visibility.emit({ model: row.model, visible: (event.target as HTMLInputElement).checked });
  }
}
