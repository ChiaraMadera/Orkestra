import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/**
 * The single screen-reader live region's text. Cross-cutting: the workbench selection, the live
 * run and several pages announce through it. Provided by the root `App` component. A newer
 * announcement replaces a pending one (one message per burst); once destroyed it writes nothing.
 */
@Injectable()
export class AnnouncerStore {
  readonly #announcement = signal<string>('');
  #timer: ReturnType<typeof setTimeout> | null = null;
  #destroyed = false;

  readonly announcement = this.#announcement.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.#destroyed = true;
      if (this.#timer !== null) {
        clearTimeout(this.#timer);
        this.#timer = null;
      }
    });
  }

  /** Sets the live region's text (cleared first, so a repeated message is read again). */
  announce(message: string): void {
    this.#announcement.set('');
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
    }
    const timer = setTimeout(() => {
      if (this.#timer === timer) {
        this.#timer = null;
      }
      if (!this.#destroyed) {
        this.#announcement.set(message);
      }
    }, 40);
    this.#timer = timer;
  }
}
