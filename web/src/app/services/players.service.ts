import { Injectable, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Firestore, collection, collectionData, orderBy, query } from '@angular/fire/firestore';
import { Observable, catchError, of } from 'rxjs';
import { Player } from '../models/player';

/** Las jugadoras del equipo, ordenadas por dorsal. Solo se leen. */
@Injectable({ providedIn: 'root' })
export class PlayersService {
  private readonly playersRef = collection(inject(Firestore), 'players');

  /** Pasa a true si Firestore no deja leer los datos. */
  readonly failed = signal(false);

  /** Es null mientras se cargan. */
  readonly players = toSignal(this.watchPlayers(), { initialValue: null });

  private watchPlayers(): Observable<Player[]> {
    const byNumber = query(this.playersRef, orderBy('number'));

    return (collectionData(byNumber, { idField: 'id' }) as Observable<Player[]>).pipe(
      catchError((err) => {
        console.error('Could not read the players:', err);
        this.failed.set(true);
        return of([]);
      }),
    );
  }
}
