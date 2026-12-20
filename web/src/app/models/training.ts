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
  /** Los minutos de cada drill, en el mismo orden. */
  drillMinutes: number[];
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
  drillMinutes: number[];
  calledIds: string[];
}

/** Un drill elegido en el formulario, con su tiempo. */
export interface DrillTime {
  id: string;
  minutes: number;
}

/** Los minutos que suman los drills. */
export const totalMinutes = (minutes: number[]) => minutes.reduce((total, each) => total + each, 0);
