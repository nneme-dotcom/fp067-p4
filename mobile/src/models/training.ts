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
  /** Los minutos de cada drill, en el mismo orden. */
  drillMinutes: number[];
  /** Ids de las jugadoras convocadas. */
  calledIds: string[];
}
