import { EnvironmentInjector, Injectable, inject, runInInjectionContext, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Firestore, collection, collectionData, deleteDoc, doc, orderBy, query, setDoc } from '@angular/fire/firestore';
import { Observable, catchError, of } from 'rxjs';
import { Match, MatchData } from '../models/match';
import { withTimeout } from '../timeout';

/** Los partidos del calendario: leer, guardar y borrar. */
@Injectable({ providedIn: 'root' })
export class MatchesService {
  private readonly firestore = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);
  private readonly matchesRef = collection(this.firestore, 'matches');

  /** Pasa a true si Firestore no deja leer los datos. */
  readonly failed = signal(false);

  /** Los partidos por fecha, siempre al día. Es null mientras se cargan. */
  readonly matches = toSignal(this.watchMatches(), { initialValue: null });

  /** Guarda un partido y devuelve su id. Si no tiene id, crea uno nuevo. */
  async save(id: string | undefined, { time, place, ...rest }: MatchData): Promise<string> {
    // La hora y el lugar vacíos no se guardan
    const data = { ...rest, ...(time ? { time } : {}), ...(place ? { place } : {}) };
    const ref = id ? doc(this.matchesRef, id) : doc(this.matchesRef);
    await withTimeout(this.run(() => setDoc(ref, data)));
    return ref.id;
  }

  async remove(id: string): Promise<void> {
    await withTimeout(this.run(() => deleteDoc(doc(this.matchesRef, id))));
  }

  private watchMatches(): Observable<Match[]> {
    const byDate = query(this.matchesRef, orderBy('date'));

    return (collectionData(byDate, { idField: 'id' }) as Observable<Match[]>).pipe(
      catchError((err) => {
        console.error('Could not read the matches:', err);
        this.failed.set(true);
        return of([]);
      }),
    );
  }

  /** AngularFire pide llamar a Firebase dentro del contexto de inyección de Angular. */
  private run<T>(call: () => T): T {
    return runInInjectionContext(this.injector, call);
  }
}
