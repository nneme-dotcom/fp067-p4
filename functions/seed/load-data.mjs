// Carga los datos iniciales en el emulador de Firestore. Lo lanza "npm run demo".
// - drills: se copian del Firestore real, que solo se lee. Si ya están, no se vuelve a pedir nada.
// - players: las 12 jugadoras ficticias de players.json.
import { readFile } from 'node:fs/promises';
import { initializeApp as initializeAdmin } from 'firebase-admin/app';
import { getFirestore as getLocalFirestore } from 'firebase-admin/firestore';
import { initializeApp } from 'firebase/app';
import { collection, getDocs, getFirestore } from 'firebase/firestore/lite';

// Puesto aquí a mano para que este script no pueda escribir en ningún otro sitio
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8180';
const projectId = process.argv[2] ?? 'fp451-9b6d0';

initializeAdmin({ projectId });
const local = getLocalFirestore();
const batch = local.batch(); // o se guarda todo o nada

const saved = await local.collection('drills').limit(1).get();
if (saved.empty) {
  // El SDK web, sin login: con las reglas publicadas puede leer los drills
  const real = getFirestore(initializeApp({ projectId: 'fp451-9b6d0' }));
  const drills = await getDocs(collection(real, 'drills'));
  drills.forEach((drill) => batch.set(local.collection('drills').doc(drill.id), drill.data()));
  console.log(`${drills.size} drills copied to the emulator.`);
}

const players = JSON.parse(await readFile(new URL('./players.json', import.meta.url), 'utf-8'));
for (const { playerId, ...data } of players) {
  batch.set(local.collection('players').doc(playerId), data);
}

await batch.commit();
console.log(`${players.length} players saved in the emulator.`);
