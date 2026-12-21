import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ResponsesComponent } from '../../components/responses/responses.component';
import { StageComponent } from '../../components/stage/stage.component';
import { totalMinutes } from '../../models/training';
import { TrainingsService } from '../../services/trainings.service';

/** Un entrenamiento: sus datos, sus drills en el campo y quién va. */
@Component({
  selector: 'app-training-detail',
  imports: [DatePipe, RouterLink, ResponsesComponent, StageComponent],
  templateUrl: './training-detail.component.html',
  styleUrl: './training-detail.component.scss',
})
export class TrainingDetailComponent {
  /** El id del entrenamiento, que viene en la dirección. */
  readonly id = input.required<string>();

  private readonly service = inject(TrainingsService);

  protected readonly trainings = this.service.trainings;
  protected readonly failed = this.service.failed;
  protected readonly training = computed(() => this.trainings()?.find((t) => t.id === this.id()));

  /** Los drills en orden, con sus minutos, para el campo. */
  protected readonly drills = computed(() => {
    const training = this.training();
    return (training?.drillIds ?? []).map((id, i) => ({ id, minutes: training?.drillMinutes[i] ?? 10 }));
  });

  protected readonly total = computed(() => totalMinutes(this.training()?.drillMinutes ?? []));
}
