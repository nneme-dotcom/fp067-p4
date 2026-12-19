import { Injectable, signal } from '@angular/core';

/**
 * Los drills marcados con el botón + de la biblioteca, en orden.
 * Con ellos empieza el formulario del entrenamiento nuevo.
 */
@Injectable({ providedIn: 'root' })
export class SelectionService {
  readonly ids = signal<string[]>([]);

  /** Añade el drill o, si ya estaba, lo quita. */
  toggle(id: string): void {
    this.ids.update((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  }

  clear(): void {
    this.ids.set([]);
  }
}
