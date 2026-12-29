import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, effect, inject, input, output, signal } from '@angular/core';
import { WorkbenchStore } from '../../core/state/workbench.store';
import {
  BandView,
  MODEL_SLOTS,
  Observation,
  Observatory,
  bestSentence,
  observationKey,
  orderMarks,
} from '../../core/utils/observatory';
import { MarkKey, ObservatoryChart } from '../observatory-chart/observatory-chart';
import { ObservatoryTooltip } from '../observatory-tooltip/observatory-tooltip';
import { ModelGlyph } from './model-glyph';

/**
 * The chart area: one full-width band per stage, with the answer sentence in its header and the plot
 * under it ("Por modelo" or "En el tiempo"). It owns the tooltip (hover, keyboard focus, tap; Enter or
 * a click pins it, Escape closes it and returns focus to the mark) and the keyboard navigation:
 * a roving tabindex per band (←/→/Home/End) and ↑/↓ to the closest observation of the neighbouring
 * band. A hidden model is not drawn; "Mejor" still counts it (it comes from the view).
 */
@Component({
  selector: 'app-observatory-bands',
  imports: [ObservatoryChart, ObservatoryTooltip, ModelGlyph],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'onFocusOut($event)' },
  templateUrl: './observatory-bands.html',
  styleUrl: './observatory-bands.css',
})
export class ObservatoryBands {
  readonly view = input.required<Observatory>();
  readonly mode = input.required<BandView>();
  readonly hidden = input.required<ReadonlySet<string>>();
  readonly selectedModel = input<string | null>(null);
  /** A mark was focused or pinned: its model becomes the selected one. */
  readonly modelSelect = output<string>();

  private readonly store = inject(WorkbenchStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly #hover = signal<string | null>(null);
  readonly #focus = signal<string | null>(null);
  readonly #pin = signal<string | null>(null);
  /** Tab stop of each band (by `stepId`). */
  readonly #current = signal<Readonly<Record<string, string>>>({});
  #hoverTimer: ReturnType<typeof setTimeout> | null = null;
  /** Focus coming back to a mark after Escape must not reopen its tooltip. */
  #skipFocus: string | null = null;

  readonly pinned = this.#pin.asReadonly();
  readonly current = this.#current.asReadonly();

  readonly sentences = computed(() => this.view().rows.map((row) => bestSentence(row.best, row.cells)));

  private readonly byKey = computed(() => new Map(this.view().observations.map((o) => [observationKey(o), o])));

  /** The observation whose tooltip is open: hover first, then keyboard focus, then the pinned one. */
  readonly active = computed<Observation | null>(() => {
    const key = this.#hover() ?? this.#focus() ?? this.#pin();
    const o = key === null ? undefined : this.byKey().get(key);
    return o && !this.hidden().has(o.model) ? o : null;
  });

  constructor() {
    // A new pipeline or period drops the keys that no longer exist.
    effect(() => {
      const known = this.byKey();
      for (const state of [this.#hover, this.#focus, this.#pin]) {
        const key = state();
        if (key !== null && !known.has(key)) {
          state.set(null);
        }
      }
    });
  }

  /** `"13.6 s"` → `["13.6", "s"]`: the number in mono, the unit in the sans of the sentence. */
  parts(duration: string): [string, string] {
    const at = duration.indexOf(' ');
    return at < 0 ? [duration, ''] : [duration.slice(0, at), duration.slice(at + 1)];
  }

  slot(model: string): number {
    return this.modelIndex(model) % MODEL_SLOTS;
  }

  modelIndex(model: string): number {
    return this.view().models.find((m) => m.model === model)?.index ?? 0;
  }

  enter(key: string): void {
    this.#cancelHover();
    this.#hover.set(key);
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

  focus(stageId: string, key: string): void {
    this.#current.update((c) => ({ ...c, [stageId]: key }));
    if (this.#skipFocus === key) {
      return;
    }
    this.#focus.set(key);
    this.#selectModelOf(key);
  }

  pin(key: string): void {
    this.#pin.set(key);
    this.#selectModelOf(key);
  }

  onFocusOut(focusEvent: FocusEvent): void {
    const next = focusEvent.relatedTarget as Element | null;
    if (next?.closest?.('app-observatory-tooltip, g.mk')) {
      return;
    }
    this.#focus.set(null);
  }

  onKeydown(bandIndex: number, mark: MarkKey): void {
    const keyboard = mark.event;
    const key = mark.key;
    if (keyboard.key === 'Enter' || keyboard.key === ' ') {
      keyboard.preventDefault();
      this.pin(key);
      return;
    }
    const bands = this.#keysByBand();
    const keys = bands[bandIndex] ?? [];
    const at = keys.indexOf(key);
    let target: string | undefined;
    switch (keyboard.key) {
      case 'ArrowRight':
        target = keys[Math.min(keys.length - 1, at + 1)];
        break;
      case 'ArrowLeft':
        target = keys[Math.max(0, at - 1)];
        break;
      case 'Home':
        target = keys[0];
        break;
      case 'End':
        target = keys[keys.length - 1];
        break;
      case 'ArrowDown':
      case 'ArrowUp': {
        const from = this.byKey().get(key);
        const dir = keyboard.key === 'ArrowDown' ? 1 : -1;
        for (let i = bandIndex + dir; from && i >= 0 && i < bands.length && !target; i += dir) {
          let best: { d: number; key: string } | null = null;
          for (const k of bands[i]) {
            const o = this.byKey().get(k)!;
            // The same model first (its column), then the closest in time.
            const d = Math.abs(o.createdAt - from.createdAt) + (o.model === from.model ? 0 : 1e13);
            if (best === null || d < best.d) {
              best = { d, key: k };
            }
          }
          target = best?.key;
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
    const key = open ? observationKey(open) : this.#pin()!;
    const insideTip = !!document.activeElement?.closest('app-observatory-tooltip');
    this.#cancelHover();
    this.#hover.set(null);
    this.#focus.set(null);
    this.#pin.set(null);
    if (insideTip) {
      const mark = this.#markEl(key);
      if (mark) {
        this.#skipFocus = key;
        mark.focus({ preventScroll: true });
        this.#skipFocus = null;
      }
    }
    this.store.announce('Detalle cerrado.');
  }

  /** A click outside the marks and the tooltip drops the pinned detail. */
  @HostListener('document:click', ['$event'])
  onDocumentClick(click: MouseEvent): void {
    const target = click.target as Element | null;
    if (target?.closest?.('app-observatory-tooltip, g.mk')) {
      return;
    }
    this.#pin.set(null);
    this.#focus.set(null);
  }

  /** Marks of every band in reading order (what ←/→ walk and ↑/↓ choose from). */
  #keysByBand(): string[][] {
    const view = this.view();
    const shown = view.models
      .filter((m) => !this.hidden().has(m.model))
      .sort((a, b) => a.index - b.index)
      .map((m) => m.model);
    return view.rows.map((row) =>
      orderMarks(
        view.observations.filter((o) => o.stepId === row.stage.stepId),
        shown,
        this.mode(),
      ).map(observationKey),
    );
  }

  #markEl(key: string): SVGGElement | undefined {
    return Array.from(this.host.querySelectorAll<SVGGElement>('g.mk')).find((g) => g.getAttribute('data-k') === key);
  }

  #selectModelOf(key: string): void {
    const o = this.byKey().get(key);
    if (o) {
      this.modelSelect.emit(o.model);
    }
  }

  #cancelHover(): void {
    if (this.#hoverTimer !== null) {
      clearTimeout(this.#hoverTimer);
      this.#hoverTimer = null;
    }
  }
}
