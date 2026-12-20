import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ResponsesComponent } from '../../components/responses/responses.component';
import { totalMinutes } from '../../models/training';
import { DrillsService } from '../../services/drills.service';
import { TrainingsService } from '../../services/trainings.service';

/** Un entrenamiento: sus datos, sus drills y quién va. */
@Component({
  selector: 'app-training-detail',
  imports: [DatePipe, RouterLink, ResponsesComponent],
  templateUrl: './training-detail.component.html',
  styleUrl: './training-detail.component.scss',
})
export class TrainingDetailComponent {
  /** El id del entrenamiento, que viene en la dirección. */
  readonly id = input.required<string>();

  private readonly service = inject(TrainingsService);
  private readonly allDrills = inject(DrillsService).drills;

  protected readonly trainings = this.service.trainings;
  protected readonly failed = this.service.failed;
  protected readonly training = computed(() => this.trainings()?.find((t) => t.id === this.id()));

  /** Los drills en orden. Si uno se ha retirado, `drill` queda vacío. Es null mientras cargan. */
  protected readonly drills = computed(() => {
    const all = this.allDrills();
    if (!all) return null;
    const training = this.training();
    return (training?.drillIds ?? []).map((id, i) => ({
      drill: all.find((d) => d.id === id),
      minutes: training?.drillMinutes[i],
    }));
  });

  protected readonly total = computed(() => totalMinutes(this.training()?.drillMinutes ?? []));
}
