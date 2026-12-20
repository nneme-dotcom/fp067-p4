import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, startWith, switchMap } from 'rxjs';
import { CallUpKind } from '../../models/call-up';
import { PlayersService } from '../../services/players.service';
import { ResponsesService } from '../../services/responses.service';

/** Qué han contestado las convocadas a un entrenamiento o a un partido, en tiempo real. */
@Component({
  selector: 'app-responses',
  templateUrl: './responses.component.html',
  styleUrl: './responses.component.scss',
})
export class ResponsesComponent {
  readonly kind = input.required<CallUpKind>();
  readonly id = input.required<string>();
  readonly calledIds = input.required<string[]>();

  private readonly service = inject(ResponsesService);
  private readonly allPlayers = inject(PlayersService).players;

  protected readonly responsesFailed = signal(false);

  /** Las respuestas. Si cambia el id, se deja de escuchar lo anterior. */
  private readonly responses = toSignal(
    toObservable(this.id).pipe(
      switchMap((id) => {
        this.responsesFailed.set(false);
        return this.service.watch(this.kind(), id).pipe(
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
    const called = this.calledIds().map((id) => ({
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
