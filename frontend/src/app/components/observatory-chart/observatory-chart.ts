import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, effect, inject, input, signal } from '@angular/core';
import { AnnouncerStore } from '../../core/state/announcer.store';
import {
  Observation,
  Observatory,
  TimeDomain,
  cellSeries,
  observationKey,
  raceOrder,
} from '../../core/utils/observatory';
import { MarkKey } from '../observatory-race/observatory-race';
import { ObservatoryStage } from '../observatory-stage/observatory-stage';

/**
 * The column of stages and everything the points share: the one open tooltip (hover, keyboard focus,
 * tap; Enter or a click pins it, Escape closes it and returns focus to the point) and the keyboard
 * navigation of the artboard: a roving tabindex per stage, Left/Right/Home/End among the points of a
 * row (ordered by duration, as they sit on the line) and Up/Down to the closest point of the
 * neighbouring row of the same stage.
 */
@Component({
  selector: 'app-observatory-chart',
  imports: [ObservatoryStage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'onFocusOut($event)' },
  template: `
    @for (row of view().rows; track row.stage.stepId; let i = $index) {
      <app-observatory-stage
        [view]="view()"
        [row]="row"
        [index]="i"
        [time]="time()"
        [active]="active()?.stepId === row.stage.stepId ? active() : null"
        [pinnedKey]="pinned()"
        [currentKey]="currentKey(row.stage.stepId)"
        (markEnter)="enter($event)"
        (markLeave)="leave()"
        (markFocus)="focus(row.stage.stepId, $event)"
        (markClick)="pin($event)"
        (markKeydown)="onKeydown(row.stage.stepId, $event)"
        (tipEnter)="keepOpen()"
        (tipLeave)="leave()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class ObservatoryChart {
  readonly view = input.required<Observatory>();
  readonly time = input.required<TimeDomain | null>();

  private readonly announcer = inject(AnnouncerStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly #hover = signal<string | null>(null);
  readonly #focus = signal<string | null>(null);
  readonly #pin = signal<string | null>(null);
  /** Tab stop of each stage (by `stepId`). */
  readonly #current = signal<Readonly<Record<string, string>>>({});
  #hoverTimer: ReturnType<typeof setTimeout> | null = null;
  /** Focus coming back to a point after Escape must not reopen its tooltip. */
  #skipFocus: string | null = null;

  readonly pinned = this.#pin.asReadonly();

  private readonly byKey = computed(() => new Map(this.view().observations.map((o) => [observationKey(o), o])));

  /** Points of each stage in reading order: row by row (race order), each row by duration. */
  private readonly keysByStage = computed(() => {
    const view = this.view();
    return new Map(
      view.rows.map((row) => [
        row.stage.stepId,
        raceOrder(row.cells).map((cell) =>
          cellSeries(view.observations, row.stage.stepId, cell.model)
            .sort((a, b) => a.durationMs - b.durationMs || a.createdAt - b.createdAt)
            .map(observationKey),
        ),
      ]),
    );
  });

  /** The observation whose tooltip is open: hover first, then keyboard focus, then the pinned one. */
  readonly active = computed<Observation | null>(() => {
    const id = this.#hover() ?? this.#focus() ?? this.#pin();
    return (id === null ? undefined : this.byKey().get(id)) ?? null;
  });

  constructor() {
    // A new pipeline or period drops the ids that no longer exist.
    effect(() => {
      const known = this.byKey();
      for (const state of [this.#hover, this.#focus, this.#pin]) {
        const id = state();
        if (id !== null && !known.has(id)) {
          state.set(null);
        }
      }
    });
  }

  /** The tab stop of a stage: the one last focused, else the first point of its first row with points. */
  currentKey(stageId: string): string | null {
    const rows = this.keysByStage().get(stageId) ?? [];
    const chosen = this.#current()[stageId];
    if (chosen && rows.some((ids) => ids.includes(chosen))) {
      return chosen;
    }
    return rows.find((ids) => ids.length > 0)?.[0] ?? null;
  }

  enter(id: string): void {
    this.#cancelHover();
    this.#hover.set(id);
  }

  leave(): void {
    this.#cancelHover();
    this.#hoverTimer = setTimeout(() => {
      this.#hoverTimer = null;
      this.#hover.set(null);
    }, 160);
  }

  /** The pointer is over the tooltip itself: keep it open. */
  keepOpen(): void {
    this.#cancelHover();
  }

  focus(stageId: string, id: string): void {
    this.#current.update((c) => ({ ...c, [stageId]: id }));
    if (this.#skipFocus !== id) {
      this.#focus.set(id);
    }
  }

  pin(id: string): void {
    this.#pin.set(id);
  }

  onFocusOut(focusEvent: FocusEvent): void {
    const next = focusEvent.relatedTarget as Element | null;
    if (next?.closest?.('app-observatory-tooltip, .mk')) {
      return;
    }
    this.#focus.set(null);
  }

  onKeydown(stageId: string, mark: MarkKey): void {
    const keyboard = mark.event;
    const id = mark.key;
    if (keyboard.key === 'Enter' || keyboard.key === ' ') {
      keyboard.preventDefault();
      this.pin(id);
      return;
    }
    const rows = this.keysByStage().get(stageId) ?? [];
    const r = rows.findIndex((ids) => ids.includes(id));
    if (r < 0) {
      return;
    }
    const ids = rows[r];
    const at = ids.indexOf(id);
    let target: string | undefined;
    switch (keyboard.key) {
      case 'ArrowRight':
        target = ids[Math.min(ids.length - 1, at + 1)];
        break;
      case 'ArrowLeft':
        target = ids[Math.max(0, at - 1)];
        break;
      case 'Home':
        target = ids[0];
        break;
      case 'End':
        target = ids[ids.length - 1];
        break;
      case 'ArrowDown':
      case 'ArrowUp': {
        const from = this.byKey().get(id)!;
        const dir = keyboard.key === 'ArrowDown' ? 1 : -1;
        for (let i = r + dir; i >= 0 && i < rows.length && !target; i += dir) {
          let best: { d: number; id: string } | null = null;
          for (const other of rows[i]) {
            const d = Math.abs(this.byKey().get(other)!.durationMs - from.durationMs);
            if (best === null || d < best.d) {
              best = { d, id: other };
            }
          }
          target = best?.id;
        }
        break;
      }
      default:
        return;
    }
    keyboard.preventDefault();
    if (target) {
      this.#markEl(target)?.focus();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    const open = this.active();
    if (!open && this.#pin() === null) {
      return;
    }
    const id = open ? observationKey(open) : this.#pin()!;
    const insideTip = !!document.activeElement?.closest('app-observatory-tooltip');
    this.#cancelHover();
    this.#hover.set(null);
    this.#focus.set(null);
    this.#pin.set(null);
    if (insideTip) {
      const point = this.#markEl(id);
      if (point) {
        this.#skipFocus = id;
        point.focus({ preventScroll: true });
        this.#skipFocus = null;
      }
    }
    this.announcer.announce('Detail closed.');
  }

  /** A click outside the points and the tooltip drops the pinned detail. */
  @HostListener('document:click', ['$event'])
  onDocumentClick(click: MouseEvent): void {
    const target = click.target as Element | null;
    if (target?.closest?.('app-observatory-tooltip, .mk')) {
      return;
    }
    this.#pin.set(null);
    this.#focus.set(null);
  }

  #markEl(id: string): HTMLElement | undefined {
    return Array.from(this.host.querySelectorAll<HTMLElement>('.mk')).find((el) => el.getAttribute('data-k') === id);
  }

  #cancelHover(): void {
    if (this.#hoverTimer !== null) {
      clearTimeout(this.#hoverTimer);
      this.#hoverTimer = null;
    }
  }
}
