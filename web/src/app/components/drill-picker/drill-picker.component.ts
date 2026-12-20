import { Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Drill } from '../../models/drill';
import { DrillTime, totalMinutes } from '../../models/training';
import { DrillFilterPipe } from '../../pipes/drill-filter.pipe';
import { DrillGroupsPipe } from '../../pipes/drill-groups.pipe';

/** Los minutos con los que entra un drill nuevo. */
export const DEFAULT_MINUTES = 10;

/** Elegir los drills de un entrenamiento, ponerlos en orden y decir cuánto dura cada uno. */
@Component({
  selector: 'app-drill-picker',
  imports: [FormsModule, DrillFilterPipe, DrillGroupsPipe],
  templateUrl: './drill-picker.component.html',
  styleUrl: './drill-picker.component.scss',
})
export class DrillPickerComponent {
  /** Todos los drills de la biblioteca. */
  readonly drills = input.required<Drill[]>();

  /** Los elegidos, en orden. Va y viene del formulario: [(chosen)]. */
  readonly chosen = model.required<DrillTime[]>();

  protected readonly search = signal('');

  /** Los elegidos con su nombre. Si un drill se ha retirado, se dice y se puede quitar. */
  protected readonly rows = computed(() =>
    this.chosen().map(({ id, minutes }) => ({
      id,
      minutes,
      name: this.drills().find((drill) => drill.id === id)?.name ?? 'Drill no longer available',
    })),
  );

  protected readonly total = computed(() => totalMinutes(this.chosen().map(({ minutes }) => minutes)));

  protected isChosen(id: string): boolean {
    return this.chosen().some((item) => item.id === id);
  }

  protected toggle(id: string): void {
    this.chosen.update((list) =>
      this.isChosen(id) ? list.filter((item) => item.id !== id) : [...list, { id, minutes: DEFAULT_MINUTES }],
    );
  }

  protected setMinutes(id: string, minutes: number): void {
    this.chosen.update((list) => list.map((item) => (item.id === id ? { id, minutes } : item)));
  }

  /** Sube (-1) o baja (+1) un drill: se cambia por el de al lado. */
  protected move(index: number, step: -1 | 1): void {
    const list = [...this.chosen()];
    [list[index], list[index + step]] = [list[index + step], list[index]];
    this.chosen.set(list);
  }
}
