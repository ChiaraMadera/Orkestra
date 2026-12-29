import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { statusLabel } from '../../core/utils/formatters';
import { Observation, ObservatoryModel, formatDateTime, formatDuration, shortRunId } from '../../core/utils/observatory';
import { ModelGlyph } from '../observatory-instruments/model-glyph';
import { StatusMark } from './status-mark';

/**
 * The Bitácora: the latest observations as a table, newest first. It is the text equivalent of the
 * chart (S6); each row links to its run in the history (`/historial/:id`). With no rows it shows
 * `message` (loading, error, empty period, every model hidden).
 */
@Component({
  selector: 'app-observatory-log',
  imports: [RouterLink, ModelGlyph, StatusMark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-log.html',
  styleUrl: './observatory-log.css',
})
export class ObservatoryLog {
  readonly rows = input.required<readonly Observation[]>();
  readonly models = input.required<readonly ObservatoryModel[]>();
  /** Shown in place of the rows when there is nothing to list. */
  readonly message = input<string | null>(null);
  readonly loading = input(false);
  readonly formatDateTime = formatDateTime;
  readonly formatDuration = formatDuration;
  readonly shortRunId = shortRunId;
  readonly skeleton = [0, 1, 2, 3, 4, 5, 6];

  modelIndex(model: string): number {
    return this.models().find((m) => m.model === model)?.index ?? 0;
  }

  rowLabel(o: Observation): string {
    return `Ejecución ${o.runId}, ${o.displayName}, ${o.model}, ${formatDuration(o.durationMs)}, ${statusLabel(o.status).toLowerCase()}`;
  }
}
