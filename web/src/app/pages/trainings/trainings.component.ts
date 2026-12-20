import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Training, totalMinutes } from '../../models/training';
import { TrainingsService } from '../../services/trainings.service';

/** La lista de entrenamientos: primero los que vienen y luego los que ya han pasado. */
@Component({
  selector: 'app-trainings',
  imports: [DatePipe, RouterLink],
  templateUrl: './trainings.component.html',
  styleUrl: './trainings.component.scss',
})
export class TrainingsComponent {
  private readonly service = inject(TrainingsService);

  protected readonly trainings = this.service.trainings;
  protected readonly failed = this.service.failed;

  protected minutes(training: Training): number {
    return totalMinutes(training.drillMinutes);
  }

  /** Los dos bloques de la página. Vienen ordenados por fecha; los pasados se dan la vuelta. */
  protected readonly blocks = computed(() => {
    const all = this.trainings() ?? [];
    const today = new Date().setHours(0, 0, 0, 0);

    return [
      { name: 'Upcoming', trainings: all.filter((t) => t.date.toMillis() >= today) },
      { name: 'Past', trainings: all.filter((t) => t.date.toMillis() < today).reverse() },
    ].filter((block) => block.trainings.length > 0);
  });
}
