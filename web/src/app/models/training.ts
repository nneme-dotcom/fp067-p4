import { Timestamp } from '@angular/fire/firestore';

/** Un entrenamiento tal como está en Firestore (colección `trainings`). */
export interface Training {
  id: string;
  title: string;
  /** Día y hora. */
  date: Timestamp;
  place: string;
  notes?: string;
  /** Los ids de los drills, en el orden en el que se hacen. */
  drillIds: string[];
  /** Los ids de las jugadoras convocadas. */
  calledIds: string[];
}

/** Lo que sale del formulario. Las fechas de creación y cambio las pone el servicio. */
export interface TrainingData {
  title: string;
  date: Date;
  place: string;
  notes: string;
  drillIds: string[];
  calledIds: string[];
}

export type Answer = 'going' | 'notGoing';

/** La respuesta de una jugadora (subcolección `responses`). El id es el de la jugadora. */
export interface TrainingResponse {
  id: string;
  answer: Answer;
}
