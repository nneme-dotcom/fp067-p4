import { Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Drill } from '../../models/drill';
import { DrillFilterPipe } from '../../pipes/drill-filter.pipe';
import { DrillGroupsPipe } from '../../pipes/drill-groups.pipe';

/** Elegir los drills de un entrenamiento y ponerlos en orden. */
@Component({
  selector: 'app-drill-picker',
  imports: [FormsModule, DrillFilterPipe, DrillGroupsPipe],
  templateUrl: './drill-picker.component.html',
  styleUrl: './drill-picker.component.scss',
})
export class DrillPickerComponent {
  /** Todos los drills de la biblioteca. */
  readonly drills = input.required<Drill[]>();

  /** Los ids elegidos, en orden. Va y viene del formulario: [(chosenIds)]. */
  readonly chosenIds = model.required<string[]>();

  protected readonly search = signal('');

  /** Los elegidos con su nombre. Si un drill se ha retirado, se dice y se puede quitar. */
  protected readonly chosen = computed(() =>
    this.chosenIds().map((id) => ({
      id,
      name: this.drills().find((drill) => drill.id === id)?.name ?? 'Drill no longer available',
    })),
  );

  protected toggle(id: string): void {
    this.chosenIds.update((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  }

  /** Sube (-1) o baja (+1) un drill: se cambia por el de al lado. */
  protected move(index: number, step: -1 | 1): void {
    const ids = [...this.chosenIds()];
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    this.chosenIds.set(ids);
  }
}
