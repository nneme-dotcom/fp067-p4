import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions';
import { onDocumentWritten } from 'firebase-functions/firestore';
import type { Training, TrainingResponse } from './models.js';
import { answerChanged, responseNotice, tokensFor, trainingNotices } from './notices.js';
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

  const devices = await loadDevices();
  await sendNotices(notices, devices, { type: 'training', trainingId: event.params.trainingId });
});

// Una jugadora responde o cambia su respuesta: aviso al entrenador
export const notifyResponse = onDocumentWritten('trainings/{trainingId}/responses/{playerId}', async (event) => {
  const before = event.data?.before.data() as TrainingResponse | undefined;
  const after = event.data?.after.data() as TrainingResponse | undefined;
  if (!answerChanged(before, after)) return;

  const devices = await loadDevices();
  if (tokensFor('coach', devices).length === 0) return; // nadie a quien avisar

  const { trainingId, playerId } = event.params;
  const db = getFirestore();
  const training = (await db.doc(`trainings/${trainingId}`).get()).data() as Training | undefined;
  if (!training) return; // el entrenamiento se ha borrado mientras tanto

  const player = await db.doc(`players/${playerId}`).get();
  const name: string = player.data()?.name ?? 'A player';

  await sendNotices([responseNotice(name, after, training)], devices, { type: 'response', trainingId });
});
