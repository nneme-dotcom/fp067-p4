// Carga los datos iniciales: drills, jugadoras, partidos y entrenamientos.
//   Emulador (lo lanza "npm run demo"):  node load-data.mjs
//   Proyecto real:                       node load-data.mjs --production vbe-eagles-p4 <correo del entrenador>
// El real necesita la clave de una cuenta de servicio en GOOGLE_APPLICATION_CREDENTIALS.
// Los entrenamientos, los partidos y los drills del P2 que ya existen no se tocan.
import { readFile } from 'node:fs/promises';
import { initializeApp as initializeAdmin } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { initializeApp } from 'firebase/app';
import { collection, getDocs, getFirestore as getPublicFirestore } from 'firebase/firestore/lite';
import { matchDocuments, trainingDocuments } from './calendar.mjs';

// El proyecto del P2, de donde se copian los drills
const DRILLS_PROJECT = 'fp451-9b6d0';
const P4_PROJECT = 'vbe-eagles-p4';

const production = process.argv[2] === '--production';
const projectId = production ? process.argv[3] : (process.argv[2] ?? P4_PROJECT);
const coachEmail = process.argv[4];

if (production) {
  if (projectId !== P4_PROJECT || !coachEmail || !process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    console.error('Use --production vbe-eagles-p4 <coach email> with GOOGLE_APPLICATION_CREDENTIALS and no emulators.');
    process.exit(1);
  }
} else {
  // Puesto aquí a mano para que, sin --production, no se pueda escribir en ningún otro sitio
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8180';
  process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9199';
}

const readJson = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf-8'));

initializeAdmin({ projectId });
const db = getFirestore();
const batch = db.batch(); // o se guarda todo o nada

// DRILLS: se copian del proyecto del P2, que solo se lee. El SDK web no necesita login para eso.
const saved = await db.collection('drills').limit(1).get();
if (saved.empty) {
  const source = getPublicFirestore(initializeApp({ projectId: DRILLS_PROJECT }));
  const drills = await getDocs(collection(source, 'drills'));
  drills.forEach((drill) => batch.set(db.collection('drills').doc(drill.id), drill.data()));
  console.log(`${drills.size} drills copied.`);
}

// CALENTAMIENTOS: no estaban en el P2
for (const { id, ...data } of await readJson('./warm-ups.json')) {
  batch.set(db.collection('drills').doc(id), data);
}

// JUGADORAS
const players = await readJson('./players.json');
for (const { playerId, ...data } of players) {
  batch.set(db.collection('players').doc(playerId), data);
}

// CALENDARIO: solo lo que falta, para no borrar lo que ya ha cambiado el entrenador
async function addMissing(name, documents) {
  const found = await db.getAll(...documents.map(({ id }) => db.collection(name).doc(id)));
  const missing = documents.filter((_, i) => !found[i].exists);
  for (const { id, data } of missing) batch.set(db.collection(name).doc(id), data);
  console.log(`${missing.length} ${name} added.`);
}

const calendar = await readJson('./calendar.json');
const now = Timestamp.now();
await addMissing('matches', matchDocuments(calendar));
await addMissing(
  'trainings',
  trainingDocuments(calendar, await readJson('./sessions.json')).map(({ id, data }) => ({ id, data: { ...data, createdAt: now, updatedAt: now } })),
);

// En producción la cuenta ya debe existir. Solo creamos la de prueba en el emulador.
if (production) {
  const user = await getAuth().getUserByEmail(coachEmail);
  if (user.disabled) throw new Error('Coach account disabled.');
  batch.set(db.collection('coaches').doc(user.uid), { email: user.email });
} else {
  const { email, password } = await readJson('./coach.json');
  const user = await getAuth()
    .getUserByEmail(email)
    .catch(() => getAuth().createUser({ email, password }));
  batch.set(db.collection('coaches').doc(user.uid), { email });
}

await batch.commit();
console.log(`Data ready in ${production ? projectId : 'the emulator'}.`);
