import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions';
import { onDocumentWritten } from 'firebase-functions/firestore';
import type { CallUpResponse, Match, Training } from './models.js';
import {
  answerChanged,
  formatDate,
  formatMatchDate,
  matchName,
  matchNotices,
  responseNotice,
  tokensFor,
  trainingNotices,
} from './notices.js';
import { loadDevices, sendNotices } from './send.js';

// En local, sin el emulador de Firestore, leerían y escribirían en la base de datos real: se paran aquí.
// Desplegadas en Firebase, FUNCTIONS_EMULATOR no existe y trabajan con la real, que es lo normal.
if (process.env.FUNCTIONS_EMULATOR === 'true' && !process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error('The Firestore emulator is not running. Start everything with: npm run demo');
}

initializeApp();

// europe-west1 es la región de funciones que corresponde a la base de datos del proyecto (eur3)
setGlobalOptions({ region: 'europe-west1', maxInstances: 1 });

// Se crea o se edita un entrenamiento: aviso a las convocadas y al entrenador
export const notifyTraining = onDocumentWritten('trainings/{trainingId}', async (event) => {
  const before = event.data?.before.data() as Training | undefined;
  const after = event.data?.after.data() as Training | undefined;

  const notices = trainingNotices(before, after);
  if (notices.length === 0) return; // nada importante ha cambiado

  await sendNotices(notices, await loadDevices(), { type: 'training', trainingId: event.params.trainingId });
});

// Lo mismo con los partidos
export const notifyMatch = onDocumentWritten('matches/{matchId}', async (event) => {
  const before = event.data?.before.data() as Match | undefined;
  const after = event.data?.after.data() as Match | undefined;

  const notices = matchNotices(before, after);
  if (notices.length === 0) return;

  await sendNotices(notices, await loadDevices(), { type: 'match', matchId: event.params.matchId });
});

// Una jugadora responde o cambia su respuesta a un entrenamiento: aviso al entrenador
export const notifyResponse = onDocumentWritten('trainings/{trainingId}/responses/{playerId}', async (event) => {
  const before = event.data?.before.data() as CallUpResponse | undefined;
  const after = event.data?.after.data() as CallUpResponse | undefined;
  if (!answerChanged(before, after)) return;

  const { trainingId, playerId } = event.params;
  const training = await read<Training>(`trainings/${trainingId}`);
  if (!training) return; // el entrenamiento se ha borrado mientras tanto

  const about = `${training.title} · ${formatDate(training.date)}`;
  await tellCoach(playerId, after, about, { type: 'response', trainingId });
});

// Lo mismo con la respuesta a un partido
export const notifyMatchResponse = onDocumentWritten('matches/{matchId}/responses/{playerId}', async (event) => {
  const before = event.data?.before.data() as CallUpResponse | undefined;
  const after = event.data?.after.data() as CallUpResponse | undefined;
  if (!answerChanged(before, after)) return;

  const { matchId, playerId } = event.params;
  const match = await read<Match>(`matches/${matchId}`);
  if (!match) return;

  const about = `Match ${matchName(match)} · ${formatMatchDate(match)}`;
  await tellCoach(playerId, after, about, { type: 'response', matchId });
});

async function read<T>(path: string): Promise<T | undefined> {
  return (await getFirestore().doc(path).get()).data() as T | undefined;
}

// Dice al entrenador qué ha respondido una jugadora
async function tellCoach(playerId: string, response: CallUpResponse, about: string, data: Record<string, string>) {
  const devices = await loadDevices();
  if (tokensFor('coach', devices).length === 0) return; // nadie a quien avisar

  const player = await read<{ name: string }>(`players/${playerId}`);
  await sendNotices([responseNotice(player?.name ?? 'A player', response, about)], devices, data);
}
