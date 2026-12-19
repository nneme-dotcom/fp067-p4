// Entrenamientos y respuestas de las jugadoras.
// Los entrenamientos solo se leen (los crea el entrenador en la web); las respuestas sí se escriben.
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore/lite';
import { db } from '../firebase';
import { Answer, Training } from '../models/training';

/** Los entrenamientos a los que está convocada una jugadora, del más antiguo al más nuevo. */
export async function getMyTrainings(playerId: string): Promise<Training[]> {
  const mine = query(collection(db, 'trainings'), where('calledIds', 'array-contains', playerId));
  const snapshot = await getDocs(mine);
  const trainings = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Training);
  // Ordeno aquí y no en la consulta: filtrar y ordenar a la vez obligaría a crear un índice en Firestore.
  return trainings.sort((a, b) => a.date.toMillis() - b.date.toMillis());
}

/** Un entrenamiento por su id, o null si ya no existe. */
export async function getTraining(id: string): Promise<Training | null> {
  const snapshot = await getDoc(doc(db, 'trainings', id));
  return snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as Training) : null;
}

// Cada jugadora tiene un solo documento de respuesta por entrenamiento: su id es el de la jugadora.
const answerRef = (trainingId: string, playerId: string) => doc(db, 'trainings', trainingId, 'responses', playerId);

/** La respuesta de una jugadora, o null si todavía no ha contestado. */
export async function getAnswer(trainingId: string, playerId: string): Promise<Answer | null> {
  const snapshot = await getDoc(answerRef(trainingId, playerId));
  return snapshot.exists() ? (snapshot.data().answer as Answer) : null;
}

/** Guarda la respuesta. Si ya había una, la cambia. */
export function saveAnswer(trainingId: string, playerId: string, answer: Answer): Promise<void> {
  return setDoc(answerRef(trainingId, playerId), { answer, answeredAt: serverTimestamp() });
}
