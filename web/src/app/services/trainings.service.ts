import { EnvironmentInjector, Injectable, inject, runInInjectionContext, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  Firestore,
  Timestamp,
  addDoc,
  collection,
  collectionData,
  deleteField,
  doc,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from '@angular/fire/firestore';
import { Observable, catchError, of } from 'rxjs';
import { Training, TrainingData, TrainingResponse } from '../models/training';
import { withTimeout } from '../timeout';

/** Leer, crear y editar los entrenamientos, y leer las respuestas de las jugadoras. */
@Injectable({ providedIn: 'root' })
export class TrainingsService {
  private readonly firestore = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);
  private readonly trainingsRef = collection(this.firestore, 'trainings');

  /** Pasa a true si Firestore no deja leer los datos. */
  readonly failed = signal(false);

  /** Los entrenamientos por fecha, siempre al día. Es null mientras se cargan. */
  readonly trainings = toSignal(this.watchTrainings(), { initialValue: null });

  /** Crea el entrenamiento y devuelve su id. */
  async create(data: TrainingData): Promise<string> {
    const { notes, ...rest } = data;
    const document = {
      ...rest,
      date: Timestamp.fromDate(data.date),
      // Sin notas, el campo no se guarda
      ...(notes ? { notes } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const ref = await withTimeout(this.run(() => addDoc(this.trainingsRef, document)));
    return ref.id;
  }

  async update(id: string, data: TrainingData): Promise<void> {
    const changes = {
      ...data,
      date: Timestamp.fromDate(data.date),
      // Si se vacían las notas, el campo se borra del documento
      notes: data.notes || deleteField(),
      updatedAt: serverTimestamp(),
    };
    await withTimeout(this.run(() => updateDoc(doc(this.firestore, 'trainings', id), changes)));
  }

  /** Las respuestas de un entrenamiento, en tiempo real. */
  watchResponses(trainingId: string): Observable<TrainingResponse[]> {
    return this.run(() => {
      const responsesRef = collection(this.firestore, 'trainings', trainingId, 'responses');
      return collectionData(responsesRef, { idField: 'id' }) as Observable<TrainingResponse[]>;
    });
  }

  private watchTrainings(): Observable<Training[]> {
    const byDate = query(this.trainingsRef, orderBy('date'));

    return (collectionData(byDate, { idField: 'id' }) as Observable<Training[]>).pipe(
      catchError((err) => {
        console.error('Could not read the trainings:', err);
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
