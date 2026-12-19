// Lectura del calendario de competición. La app solo lo enseña: los partidos los cambia el entrenador en la web.
import { collection, getDocs, orderBy, query } from 'firebase/firestore/lite';
import { db } from '../firebase';
import { Match } from '../models/match';

/** Todos los partidos, por fecha. */
export async function getMatches(): Promise<Match[]> {
  const snapshot = await getDocs(query(collection(db, 'matches'), orderBy('date')));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Match);
}
