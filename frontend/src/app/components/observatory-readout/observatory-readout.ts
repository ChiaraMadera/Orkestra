import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  MIN_SAMPLES,
  Observation,
  Observatory,
  eligible,
  formatDateTime,
  formatDuration,
  formatPercent,
  noBestText,
  shortRunId,
} from '../../core/utils/observatory';
import { ModelGlyph } from '../observatory-instruments/model-glyph';
import { StatusMark } from '../observatory-log/status-mark';

interface BestItem {
  stageId: string;
  name: string;
  /** Model name and index when the stage has a "Mejor"; otherwise the reason text. */
  model: string | null;
  slot: number;
  reason: string;
  median: string;
  n: string;
}

/** Hue/shape index (`index % 3`) of a model of the view; `0` when unknown. */
function slotOf(view: Observatory, model: string | null): number {
  const found = view.models.find((m) => m.model === model);
  return found ? found.index % 3 : 0;
}

/**
 * Right panel "Lectura": the statistics of the selected stage × model (median, p25–p75, n, % comp.,
 * "Elegible"), "Mejor por etapa" (each row selects its stage), the single-line rule and, only when
 * a mark is selected, that observation with a link to its run. n is shown wherever a number is.
 */
@Component({
  selector: 'app-observatory-readout',
  imports: [RouterLink, ModelGlyph, StatusMark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-readout.html',
  styleUrl: './observatory-readout.css',
})
export class ObservatoryReadout {
  readonly view = input.required<Observatory>();
  readonly stageId = input<string | null>(null);
  readonly model = input<string | null>(null);
  readonly observation = input<Observation | null>(null);
  readonly stageSelect = output<string>();
  readonly formatDateTime = formatDateTime;
  readonly shortRunId = shortRunId;

  private readonly row = computed(() => this.view().rows.find((r) => r.stage.stepId === this.stageId()) ?? null);
  private readonly modelIdx = computed(() => this.view().models.findIndex((m) => m.model === this.model()));
  readonly cell = computed(() => {
    const i = this.modelIdx();
    return i < 0 ? null : (this.row()?.cells[i] ?? null);
  });
  readonly slot = computed(() => slotOf(this.view(), this.model()));
  readonly index = computed(() => this.view().models[this.modelIdx()]?.index ?? 0);
  readonly stageName = computed(() => this.row()?.stage.name ?? '');

  /** The statistics need n ≥ 3 completed steps; below it they are dashes (n is still shown). */
  readonly enough = computed(() => (this.cell()?.n ?? 0) >= MIN_SAMPLES);
  readonly none = computed(() => (this.cell()?.observed ?? 0) === 0);
  readonly isEligible = computed(() => !!this.cell() && eligible(this.cell()!));
  readonly median = computed(() => formatDuration(this.cell()?.median ?? null));
  readonly spread = computed(() => {
    const c = this.cell();
    return c && c.p25 !== null && c.p75 !== null ? `${(c.p25 / 1000).toFixed(1)}–${formatDuration(c.p75)}` : '—';
  });
  readonly nText = computed(() => `${this.cell()?.n ?? 0}/${this.cell()?.observed ?? 0}`);
  readonly rate = computed(() => (this.none() ? '—' : formatPercent(this.cell()!.rate)));

  readonly best = computed<BestItem[]>(() =>
    this.view().rows.map((r) => {
      const b = r.best;
      return {
        stageId: r.stage.stepId,
        name: `${r.stage.stepIndex + 1}. ${r.stage.name}`,
        model: b.kind === 'best' ? b.model : null,
        slot: b.kind === 'best' ? slotOf(this.view(), b.model) : 0,
        reason: b.kind === 'none' ? noBestText(b.reason) : '',
        median: b.kind === 'best' ? formatDuration(b.cell.median) : '—',
        n: b.kind === 'best' ? `n=${b.cell.n}` : '',
      };
    }),
  );

  /** Details of the selected observation: its cell's range and last observation. */
  readonly detail = computed(() => {
    const o = this.observation();
    if (!o) {
      return null;
    }
    const row = this.view().rows.find((r) => r.stage.stepId === o.stepId);
    const cell = row?.cells[this.view().models.findIndex((m) => m.model === o.model)];
    const enough = !!cell && cell.n >= MIN_SAMPLES;
    return {
      duration: formatDuration(o.durationMs),
      range: enough ? `${(cell.min! / 1000).toFixed(1)}–${formatDuration(cell.max)}` : '—',
      last: cell?.lastAt ? formatDateTime(cell.lastAt) : '—',
      slot: slotOf(this.view(), o.model),
      index: this.view().models.find((m) => m.model === o.model)?.index ?? 0,
    };
  });
}
