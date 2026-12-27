import { Component, input } from '@angular/core';
import { RunDetailDto } from '../../core/models/api.models';
import { formatDuration } from '../../core/utils/formatters';

/** Banner shown while inspecting a run loaded from the history. */
@Component({
  selector: 'p[app-saved-run-banner]',
  templateUrl: './saved-run-banner.html',
  styleUrl: './saved-run-banner.css',
  host: { class: 'history-banner' },
})
export class SavedRunBanner {
  readonly run = input.required<RunDetailDto>();
  readonly formatDuration = formatDuration;
}
