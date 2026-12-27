import { Injectable, signal } from '@angular/core';

export type ColorScheme = 'dark' | 'light';

const STORAGE_KEY = 'color-scheme';

/**
 * Gestiona el esquema de color (oscuro por defecto) sincronizando
 * `<meta name="color-scheme">`, `localStorage` y pestañas abiertas.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly scheme = signal<ColorScheme>(this.readInitialScheme());

  constructor() {
    if (typeof window !== 'undefined') {
      this.applyMeta(this.scheme());
      window.addEventListener('storage', (event) => {
        if (event.key === STORAGE_KEY) {
          const next: ColorScheme = event.newValue === 'light' ? 'light' : 'dark';
          this.scheme.set(next);
          this.applyMeta(next);
        }
      });
    }
  }

  toggle(): void {
    const next: ColorScheme = this.scheme() === 'dark' ? 'light' : 'dark';
    this.scheme.set(next);
    this.applyMeta(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Sin almacenamiento persistente; el cambio sigue aplicado en la sesión.
    }
  }

  private readInitialScheme(): ColorScheme {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }

  private applyMeta(scheme: ColorScheme): void {
    if (typeof document === 'undefined') {
      return;
    }
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) {
      meta.content = scheme;
    }
  }
}
