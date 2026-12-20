import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnimationComponent } from '../../components/animation/animation.component';
import { Drill } from '../../models/drill';
import { DrillsService } from '../../services/drills.service';
import { TrainingsService } from '../../services/trainings.service';

/**
 * La vista de pista: los drills de un entrenamiento a pantalla completa, para tenerlos a mano
 * en la tableta. Caben cuatro, cada uno con su animación, objetivo y descripción.
 */
@Component({
  selector: 'app-court',
  imports: [RouterLink, AnimationComponent],
  templateUrl: './court.component.html',
  styleUrl: './court.component.scss',
})
export class CourtComponent {
  /** El id del entrenamiento, que viene en la dirección. */
  readonly id = input.required<string>();

  private readonly allDrills = inject(DrillsService).drills;
  private readonly trainings = inject(TrainingsService).trainings;

  protected readonly training = computed(() => this.trainings()?.find((t) => t.id === this.id()));
  protected readonly loading = computed(() => !this.trainings() || !this.allDrills());

  /** Los drills en el orden del entrenamiento. Si uno se ha retirado, no sale. */
  protected readonly drills = computed(() =>
    (this.training()?.drillIds ?? [])
      .map((id, i) => ({
        drill: this.allDrills()?.find((drill) => drill.id === id),
        minutes: this.training()?.drillMinutes[i],
      }))
      .filter((item): item is { drill: Drill; minutes: number } => !!item.drill),
  );
}
