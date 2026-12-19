// Un entrenamiento (colección `trainings` de Firestore). Lo crea el entrenador en la web.
import { Timestamp } from 'firebase/firestore/lite';

export interface Training {
  /** Lo pone Firestore al crear el documento. */
  id: string;
  title: string;
  /** Día y hora. */
  date: Timestamp;
  place: string;
  notes?: string;
  /** Ids de los drills, en el orden en que se hacen. */
  drillIds: string[];
  /** Ids de las jugadoras convocadas. */
  calledIds: string[];
}

/** Respuesta de una jugadora. Si no hay documento en `responses`, todavía no ha contestado. */
export type Answer = 'going' | 'notGoing';
