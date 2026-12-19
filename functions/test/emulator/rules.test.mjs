// Comprueba firestore.p4.rules en el emulador
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';

let env;
let db; // cliente sin login, como las apps

const training = {
  title: 'Serve day',
  date: Timestamp.fromDate(new Date('2026-12-22T18:00:00Z')),
  place: 'Echternach gym',
  drillIds: ['a'],
  calledIds: ['player-01'],
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
};
const device = { platform: 'web', role: 'coach', playerId: null, updatedAt: serverTimestamp() };

before(async () => {
  const rules = await readFile(new URL('../../../firestore.p4.rules', import.meta.url), 'utf-8');
  env = await initializeTestEnvironment({
    projectId: 'demo-fp067-p4-rules', // otro proyecto, para no disparar las funciones
    firestore: { rules },
  });
  db = env.unauthenticatedContext().firestore();
});
after(() => env?.cleanup());

test('drills y players: se leen pero no se escriben', async () => {
  await assertSucceeds(getDocs(collection(db, 'drills')));
  await assertFails(setDoc(doc(db, 'drills/pepper'), { name: 'Other' }));
  await assertSucceeds(getDocs(collection(db, 'players')));
  await assertFails(setDoc(doc(db, 'players/player-01'), { name: 'Other', number: 1 }));
});

test('trainings: solo con los campos y tipos correctos', async () => {
  const ref = doc(db, 'trainings/t1');
  await assertSucceeds(setDoc(ref, training));
  await assertSucceeds(setDoc(ref, { ...training, notes: 'Bring water' }));
  await assertSucceeds(getDoc(ref));
  await assertFails(setDoc(ref, { ...training, title: '' }));
  await assertFails(setDoc(ref, { ...training, date: '2026-12-22' }));
  await assertFails(setDoc(ref, { ...training, calledIds: 'player-01' }));
  await assertFails(setDoc(ref, { ...training, extra: true }));
  const { place, ...withoutPlace } = training;
  await assertFails(setDoc(ref, withoutPlace));
  await assertFails(deleteDoc(ref));
});

test('responses: solo jugadoras convocadas y respuestas válidas', async () => {
  const response = { answer: 'going', answeredAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(db, 'trainings/t1/responses/player-01'), response));
  await assertSucceeds(getDocs(collection(db, 'trainings/t1/responses')));
  await assertFails(setDoc(doc(db, 'trainings/t1/responses/player-01'), { ...response, answer: 'maybe' }));
  await assertFails(setDoc(doc(db, 'trainings/t1/responses/player-09'), response));
});

test('devices: cada app guarda el suyo, pero nadie lee los tokens', async () => {
  const ref = doc(db, 'devices/token-1');
  await assertSucceeds(setDoc(ref, device));
  await assertSucceeds(setDoc(ref, { ...device, platform: 'android', role: 'player', playerId: 'player-01' }));
  await assertFails(getDoc(ref));
  await assertFails(getDocs(collection(db, 'devices')));
  await assertFails(setDoc(ref, { ...device, role: 'admin' }));
  await assertFails(deleteDoc(ref));
});
