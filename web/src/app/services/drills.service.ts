import { Injectable, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Firestore, collection, collectionData } from '@angular/fire/firestore';
import { Observable, catchError, map, of } from 'rxjs';
import firebaseConfig from '../firebase.config.json';
import { Drill } from '../models/drill';

/** La biblioteca de drills. En este producto solo se lee. */
@Injectable({ providedIn: 'root' })
export class DrillsService {
  private readonly drillsRef = collection(inject(Firestore), 'drills');

  /** Es false hasta que se ponen los datos del proyecto en firebase.config.json. */
  readonly configured = !firebaseConfig.projectId.startsWith('YOUR_');

  /** Pasa a true si Firestore no deja leer los datos. */
  readonly failed = signal(false);

  /**
   * Los drills, siempre al día: Firestore avisa en cuanto algo cambia.
   * Es null mientras se cargan.
   */
  readonly drills = toSignal(this.watchDrills(), { initialValue: null });

  private watchDrills(): Observable<Drill[] | null> {
    if (!this.configured) return of([]);

    return (collectionData(this.drillsRef, { idField: 'id' }) as Observable<Drill[]>).pipe(
      // Los drills retirados no se enseñan
      map((list) => list.filter((drill) => !drill.retired).sort((a, b) => a.name.localeCompare(b.name))),
      catchError((err) => {
        console.error('Could not read the drills:', err);
        this.failed.set(true);
        return of([]);
      }),
    );
  }
}
