import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  DEFAULT_BITACORA_LIMIT,
  MIN_SAMPLES,
  Observatory,
  bitacora,
  raceOrder,
  formatPercent,
  formatSecondsPlain,
  formatSecondsRange,
} from '../../core/utils/observatory';
import { ModelGlyph } from '../observatory-bands/model-glyph';
import { ObservatoryLog } from '../observatory-log/observatory-log';

interface CellVm {
  model: string;
  index: number;
  n: string;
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
 * Bitácora of the latest observations. It is the text equivalent of the races (S6).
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

  readonly tables = computed<TableVm[]>(() => {
    const view = this.view();
    return view.rows.map((row, i) => ({
      name: `${i + 1}. ${row.stage.name}`,
      stage: row.stage.name,
      rows: raceOrder(row.cells)
        .map((cell) => ({ cell, index: view.models.find((m) => m.model === cell.model)?.index ?? 0 }))
        .map(({ cell, index }) => {
        const enough = cell.n >= MIN_SAMPLES;
        return {
          model: cell.model,
          index,
          n: `${cell.n}${cell.observed > cell.n ? `/${cell.observed}` : ''}`,
          median: enough ? formatSecondsPlain(cell.median) : '—',
          quartiles: enough ? formatSecondsRange(cell.p25, cell.p75) : '—',
          range: enough ? formatSecondsRange(cell.min, cell.max) : '—',
          rate: cell.observed > 0 ? formatPercent(cell.rate) : '—',
        };
      }),
    }));
  });

  readonly logRows = computed(() => bitacora(this.view().observations, DEFAULT_BITACORA_LIMIT));
  readonly logTotal = computed(() => this.view().observations.length);
}
