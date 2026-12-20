// Lectura de los entrenamientos. Los crea el entrenador en la web: la app no los cambia.
import { collection, doc, getDoc, getDocs, orderBy, query } from 'firebase/firestore/lite';
import { db } from '../firebase';
import { Training } from '../models/training';

/** Todos los entrenamientos, por fecha. */
export async function getTrainings(): Promise<Training[]> {
  const snapshot = await getDocs(query(collection(db, 'trainings'), orderBy('date')));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Training);
}

/** Un entrenamiento por su id, o null si ya no existe. */
export async function getTraining(id: string): Promise<Training | null> {
  const snapshot = await getDoc(doc(db, 'trainings', id));
  return snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as Training) : null;
}
