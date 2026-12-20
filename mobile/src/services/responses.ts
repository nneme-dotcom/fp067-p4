// Las respuestas de las jugadoras. Se guardan igual en los entrenamientos y en los partidos.
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore/lite';
import { db } from '../firebase';
import { Answer, CallUpKind } from '../models/callUp';

// Cada jugadora tiene un solo documento de respuesta por convocatoria: su id es el de la jugadora.
const answerRef = (kind: CallUpKind, id: string, playerId: string) => doc(db, kind, id, 'responses', playerId);

/** La respuesta de una jugadora, o null si todavía no ha contestado. */
export async function getAnswer(kind: CallUpKind, id: string, playerId: string): Promise<Answer | null> {
  const snapshot = await getDoc(answerRef(kind, id, playerId));
  return snapshot.exists() ? (snapshot.data().answer as Answer) : null;
}

/** Guarda la respuesta. Si ya había una, la cambia. */
export function saveAnswer(kind: CallUpKind, id: string, playerId: string, answer: Answer): Promise<void> {
  return setDoc(answerRef(kind, id, playerId), { answer, answeredAt: serverTimestamp() });
}
