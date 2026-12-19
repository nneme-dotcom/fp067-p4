import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Drill, SPACES, Space } from '../../models/drill';
import { DrillFilterPipe } from '../../pipes/drill-filter.pipe';
import { DrillGroupsPipe } from '../../pipes/drill-groups.pipe';

/** La lista de la biblioteca, con su buscador. */
@Component({
  selector: 'app-drills',
  imports: [FormsModule, RouterLink, DrillFilterPipe, DrillGroupsPipe],
  templateUrl: './drills.component.html',
  styleUrl: './drills.component.scss',
})
export class DrillsComponent {
  /** Los drills de la base de datos. Es null mientras se cargan. */
  readonly drills = input<Drill[] | null>(null);

  /** True si no se han podido leer los datos. */
  readonly failed = input(false);

  /** El drill abierto, para pintarlo en lima. */
  readonly selectedId = input<string | null>(null);

  /** Los ids de los drills elegidos para el entrenamiento nuevo. */
  readonly chosenIds = input<readonly string[]>([]);

  readonly drillSelected = output<Drill>();
  readonly drillToggled = output<Drill>();

  protected readonly spaces = SPACES;

  /** Lo que se escribe en el buscador y el espacio elegido. */
  protected readonly search = signal('');
  protected readonly space = signal<Space | ''>('');

  protected clearFilters(): void {
    this.search.set('');
    this.space.set('');
  }
}
