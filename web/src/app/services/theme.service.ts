import { Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme';

/** El tema guardado o, si nunca se ha elegido, el del sistema. */
function currentTheme(): Theme {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

/** Pone el tema en <html>: de ahí lo leen Bootstrap y nuestras variables de styles.scss. */
export function applyTheme(theme = currentTheme()): void {
  document.documentElement.dataset['bsTheme'] = theme;
}

/** El tema claro u oscuro de la web. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<Theme>(currentTheme());

  toggle(): void {
    const next = this.theme() === 'dark' ? 'light' : 'dark';
    localStorage.setItem(STORAGE_KEY, next);
    this.theme.set(next);
    applyTheme(next);
  }
}
