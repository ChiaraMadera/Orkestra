import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  DEFAULT_BITACORA_LIMIT,
  MIN_SAMPLES,
  Observatory,
  bitacora,
  formatPercent,
  formatSecondsPlain,
  formatSecondsRange,
} from '../../core/utils/observatory';
import { ModelGlyph } from '../observatory-bands/model-glyph';
import { ObservatoryLog } from '../observatory-log/observatory-log';

interface CellVm {
  model: string;
  index: number;
  n: number;
  median: string;
  quartiles: string;
  range: string;
  rate: string;
}

interface TableVm {
  name: string;
  stage: string;
  rows: CellVm[];
}

/**
 * "Ver datos": a `<details>`, closed by default, with the exact numbers of the charts (one compact
 * table per stage: model, n, median, p25–p75, min–max, % completed; units in the header) and the
 * Bitácora of the latest observations. It is the text equivalent of the bands (S6). Models hidden in
 * the legend stay in the stage tables (the numbers do not change) but leave the Bitácora.
 */
@Component({
  selector: 'app-observatory-data',
  imports: [ModelGlyph, ObservatoryLog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-data.html',
  styleUrl: './observatory-data.css',
})
export class ObservatoryData {
  readonly view = input.required<Observatory>();
  readonly hidden = input.required<ReadonlySet<string>>();
  /** Shown instead of the tables while there is nothing to tabulate (loading, error, empty period). */
  readonly message = input<string | null>(null);

  readonly tables = computed<TableVm[]>(() => {
    const view = this.view();
    return view.rows.map((row, i) => ({
      name: `${i + 1}. ${row.stage.name}`,
      stage: row.stage.name,
      rows: row.cells
        .map((cell, j) => ({ cell, index: view.models[j].index }))
        .sort((a, b) => a.index - b.index)
        .map(({ cell, index }) => {
        const enough = cell.n >= MIN_SAMPLES;
        return {
          model: cell.model,
          index,
          n: cell.n,
          median: enough ? formatSecondsPlain(cell.median) : '—',
          quartiles: enough ? formatSecondsRange(cell.p25, cell.p75) : '—',
          range: enough ? formatSecondsRange(cell.min, cell.max) : '—',
          rate: cell.observed > 0 ? formatPercent(cell.rate) : '—',
        };
      }),
    }));
  });

  private readonly visible = computed(() => this.view().observations.filter((o) => !this.hidden().has(o.model)));
  readonly logRows = computed(() => bitacora(this.visible(), DEFAULT_BITACORA_LIMIT));
  readonly logTotal = computed(() => this.visible().length);
  readonly logMessage = computed(() =>
    this.logTotal() === 0 ? 'Todos los modelos están ocultos. Activá uno en la leyenda.' : null,
  );
}
