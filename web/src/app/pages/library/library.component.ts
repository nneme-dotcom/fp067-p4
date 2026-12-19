import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { DetailComponent } from '../../components/detail/detail.component';
import { DrillsComponent } from '../../components/drills/drills.component';
import { Drill } from '../../models/drill';
import { DrillsService } from '../../services/drills.service';
import { SelectionService } from '../../services/selection.service';

/** Por debajo de este ancho (móvil) la lista y el detalle van uno debajo del otro. */
const STACKED_LAYOUT = '(max-width: 767.98px)';

/** La biblioteca de drills: la lista a la izquierda y el drill abierto a la derecha. */
@Component({
  selector: 'app-library',
  imports: [DrillsComponent, DetailComponent],
  templateUrl: './library.component.html',
  styleUrl: './library.component.scss',
})
export class LibraryComponent {
  /** El drill con el que se abre la página: /drills?drill=pepper-short */
  readonly drill = input<string>();

  private readonly service = inject(DrillsService);
  private readonly selection = inject(SelectionService);

  protected readonly drills = this.service.drills;
  protected readonly failed = this.service.failed;
  protected readonly chosenIds = this.selection.ids;

  /** El id del drill abierto. Empieza con el de la dirección, si lo hay. */
  protected readonly selectedId = linkedSignal<string | null>(() => this.drill() ?? null);

  /** Se busca en la lista cada vez: si cambia en Firestore, el detalle se actualiza solo. */
  protected readonly selected = computed(
    () => this.drills()?.find((d) => d.id === this.selectedId()) ?? null,
  );

  protected toggle(drill: Drill): void {
    this.selection.toggle(drill.id);
  }

  protected open(drill: Drill): void {
    this.selectedId.set(drill.id);

    // En el móvil el detalle queda debajo de la lista, así que bajamos hasta él
    if (window.matchMedia(STACKED_LAYOUT).matches) {
      requestAnimationFrame(() =>
        document.getElementById('drill-zone')?.scrollIntoView({ behavior: 'smooth' }),
      );
    }
  }

  protected close(): void {
    const closedId = this.selectedId();
    this.selectedId.set(null);

    // Al cerrar, el foco del teclado vuelve al drill que estaba abierto
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-drill-id="${closedId}"]`)?.focus(),
    );
  }
}
