import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { Firestore, collection, collectionData } from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { CallUpKind, CallUpResponse } from '../models/call-up';

/** Las respuestas de las jugadoras a un entrenamiento o a un partido. */
@Injectable({ providedIn: 'root' })
export class ResponsesService {
  private readonly firestore = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);

  /** Las respuestas, en tiempo real. */
  watch(kind: CallUpKind, id: string): Observable<CallUpResponse[]> {
    // AngularFire pide llamar a Firebase dentro del contexto de inyección de Angular
    return runInInjectionContext(this.injector, () => {
      const responsesRef = collection(this.firestore, kind, id, 'responses');
      return collectionData(responsesRef, { idField: 'id' }) as Observable<CallUpResponse[]>;
    });
  }
}
