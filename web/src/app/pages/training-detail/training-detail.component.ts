import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of, startWith, switchMap } from 'rxjs';
import { DrillsService } from '../../services/drills.service';
import { PlayersService } from '../../services/players.service';
import { TrainingsService } from '../../services/trainings.service';

/** Un entrenamiento: sus datos, sus drills y quién va, en tiempo real. */
@Component({
  selector: 'app-training-detail',
  imports: [DatePipe, RouterLink],
  templateUrl: './training-detail.component.html',
  styleUrl: './training-detail.component.scss',
})
export class TrainingDetailComponent {
  /** El id del entrenamiento, que viene en la dirección. */
  readonly id = input.required<string>();

  private readonly service = inject(TrainingsService);
  private readonly allDrills = inject(DrillsService).drills;
  private readonly allPlayers = inject(PlayersService).players;

  protected readonly trainings = this.service.trainings;
  protected readonly failed = this.service.failed;
  protected readonly training = computed(() => this.trainings()?.find((t) => t.id === this.id()));

  /** Los drills en orden. Si uno se ha retirado, `drill` queda vacío. Es null mientras cargan. */
  protected readonly drills = computed(() => {
    const all = this.allDrills();
    if (!all) return null;
    return (this.training()?.drillIds ?? []).map((id) => ({ id, drill: all.find((d) => d.id === id) }));
  });

  protected readonly responsesFailed = signal(false);

  /** Las respuestas. Si se abre otro entrenamiento, se deja de escuchar el anterior. */
  private readonly responses = toSignal(
    toObservable(this.id).pipe(
      switchMap((id) => {
        this.responsesFailed.set(false);
        return this.service.watchResponses(id).pipe(
          startWith(null),
          catchError((err) => {
            console.error('Could not read the responses:', err);
            this.responsesFailed.set(true);
            return of(null);
          }),
        );
      }),
    ),
    { initialValue: null },
  );

  /** Las convocadas en tres grupos. Es null mientras se cargan los datos. */
  protected readonly groups = computed(() => {
    const responses = this.responses();
    const players = this.allPlayers();
    if (!responses || !players) return null;

    // Solo cuentan las convocadas: si alguien contestó y ya no lo está, no sale
    const called = (this.training()?.calledIds ?? []).map((id) => ({
      id,
      player: players.find((player) => player.id === id),
      // Sin documento de respuesta = sin contestar
      answer: responses.find((response) => response.id === id)?.answer,
    }));

    return [
      { name: 'Going', kind: 'going', icon: 'bi-check-circle-fill', players: called.filter((c) => c.answer === 'going') },
      { name: "Can't go", kind: 'not-going', icon: 'bi-x-circle-fill', players: called.filter((c) => c.answer === 'notGoing') },
      { name: 'No answer yet', kind: 'waiting', icon: 'bi-hourglass-split', players: called.filter((c) => !c.answer) },
    ];
  });
}
