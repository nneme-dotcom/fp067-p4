// Lectura de los partidos. Los apunta el entrenador en la web: la app no los cambia.
import { collection, doc, getDoc, getDocs, orderBy, query } from 'firebase/firestore/lite';
import { mondayOf } from '../days';
import { db } from '../firebase';
import { Match } from '../models/match';
import { getAnswer } from './responses';

/** Todos los partidos, por fecha. */
export async function getMatches(): Promise<Match[]> {
  const snapshot = await getDocs(query(collection(db, 'matches'), orderBy('date')));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Match);
}

/** Un partido por su id, o null si ya no existe. */
export async function getMatch(id: string): Promise<Match | null> {
  const snapshot = await getDoc(doc(db, 'matches', id));
  return snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as Match) : null;
}

/** ¿Ha aceptado la jugadora un partido de la semana de ese día? Entonces puede ver los drills de esos entrenamientos. */
export async function playsThatWeek(day: string, playerId: string): Promise<boolean> {
  const week = mondayOf(day);
  const matches = (await getMatches()).filter((m) => mondayOf(m.date) === week && m.calledIds.includes(playerId));
  const answers = await Promise.all(matches.map((m) => getAnswer('matches', m.id, playerId)));
  return answers.includes('going');
}
