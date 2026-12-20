// Comprueba firestore.rules en el emulador
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';

let env;
let player; // sin sesión, como la app de las jugadoras
let coach; // con sesión y con su documento en `coaches`
let stranger; // con sesión, pero no es entrenador

const training = {
  title: 'Serve day',
  date: Timestamp.fromDate(new Date('2026-12-22T18:00:00Z')),
  place: 'Echternach gym',
  drillIds: ['a'],
  drillMinutes: [15],
  calledIds: ['player-01'],
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
};
const match = { date: '2027-01-16', opponent: 'Escher VBC 1', home: false, calledIds: ['player-01'] };
const phone = { platform: 'android', role: 'player', playerId: 'player-01', updatedAt: serverTimestamp() };
const browser = { platform: 'web', role: 'coach', playerId: null, updatedAt: serverTimestamp() };

before(async () => {
  const rules = await readFile(new URL('../../../firestore.rules', import.meta.url), 'utf-8');
  env = await initializeTestEnvironment({
    projectId: 'demo-fp067-p4-rules', // otro proyecto, para no disparar las funciones
    firestore: { rules },
  });
  await env.withSecurityRulesDisabled((admin) => setDoc(doc(admin.firestore(), 'coaches/coach-1'), { email: 'c@example.com' }));
  player = env.unauthenticatedContext().firestore();
  coach = env.authenticatedContext('coach-1').firestore();
  stranger = env.authenticatedContext('someone').firestore();
});
after(() => env?.cleanup());

test('drills y players: se leen, pero no los escribe ni el entrenador', async () => {
  await assertSucceeds(getDocs(collection(player, 'drills')));
  await assertSucceeds(getDocs(collection(player, 'players')));
  for (const db of [player, coach]) {
    await assertFails(setDoc(doc(db, 'drills/pepper'), { name: 'Other' }));
    await assertFails(setDoc(doc(db, 'players/player-01'), { name: 'Other', number: 1 }));
  }
});

test('coaches: cada uno lee el suyo y nadie puede hacerse entrenador', async () => {
  await assertSucceeds(getDoc(doc(coach, 'coaches/coach-1')));
  await assertSucceeds(getDoc(doc(stranger, 'coaches/someone')));
  await assertFails(getDoc(doc(stranger, 'coaches/coach-1')));
  await assertFails(getDoc(doc(player, 'coaches/coach-1')));
  await assertFails(setDoc(doc(stranger, 'coaches/someone'), { email: 'x@example.com' }));
});

test('trainings: todas los leen y solo los escribe el entrenador', async () => {
  await assertSucceeds(setDoc(doc(coach, 'trainings/t1'), training));
  await assertSucceeds(getDoc(doc(player, 'trainings/t1')));
  await assertFails(setDoc(doc(player, 'trainings/t1'), training));
  await assertFails(setDoc(doc(stranger, 'trainings/t1'), training));
  await assertFails(deleteDoc(doc(coach, 'trainings/t1')));
});

test('trainings: solo con los campos y tipos correctos', async () => {
  const ref = doc(coach, 'trainings/t1');
  await assertSucceeds(setDoc(ref, { ...training, notes: 'Bring water' }));
  await assertFails(setDoc(ref, { ...training, title: '' }));
  await assertFails(setDoc(ref, { ...training, date: '2026-12-22' }));
  await assertFails(setDoc(ref, { ...training, calledIds: 'player-01' }));
  await assertFails(setDoc(ref, { ...training, drillMinutes: [15, 20] }));
  await assertFails(setDoc(ref, { ...training, extra: true }));
  const { place, ...withoutPlace } = training;
  await assertFails(setDoc(ref, withoutPlace));
});

test('matches: todas los leen y solo los cambia el entrenador, con datos correctos', async () => {
  const ref = doc(coach, 'matches/m1');
  await assertSucceeds(setDoc(ref, match));
  await assertSucceeds(setDoc(ref, { ...match, time: '19:00', place: 'Esch' }));
  await assertSucceeds(getDocs(collection(player, 'matches')));
  await assertFails(setDoc(doc(player, 'matches/m1'), match));
  await assertFails(setDoc(doc(stranger, 'matches/m1'), match));
  await assertFails(deleteDoc(doc(player, 'matches/m1')));
  await assertFails(setDoc(ref, { ...match, date: '16/01/2027' }));
  await assertFails(setDoc(ref, { ...match, time: '7pm' }));
  await assertFails(setDoc(ref, { ...match, opponent: '' }));
  await assertFails(setDoc(ref, { ...match, calledIds: 'player-01' }));
  await assertFails(setDoc(ref, { ...match, extra: true }));
  await assertSucceeds(deleteDoc(ref));
});

test('responses: sin sesión, pero solo de jugadoras convocadas y con respuestas válidas', async () => {
  const response = { answer: 'going', answeredAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(player, 'trainings/t1/responses/player-01'), response));
  await assertSucceeds(getDocs(collection(player, 'trainings/t1/responses')));
  await assertFails(setDoc(doc(player, 'trainings/t1/responses/player-01'), { ...response, answer: 'maybe' }));
  await assertFails(setDoc(doc(player, 'trainings/t1/responses/player-09'), response));
  // Y lo mismo en un partido
  await assertSucceeds(setDoc(doc(coach, 'matches/m2'), match));
  await assertSucceeds(setDoc(doc(player, 'matches/m2/responses/player-01'), response));
  await assertSucceeds(getDocs(collection(player, 'matches/m2/responses')));
  await assertFails(setDoc(doc(player, 'matches/m2/responses/player-01'), { ...response, answer: 'maybe' }));
  await assertFails(setDoc(doc(player, 'matches/m2/responses/player-09'), response));
});

test('devices: la jugadora registra su móvil, el entrenador su navegador y nadie lee los tokens', async () => {
  await assertSucceeds(setDoc(doc(player, 'devices/phone'), phone));
  await assertSucceeds(setDoc(doc(coach, 'devices/browser'), browser));
  await assertFails(setDoc(doc(player, 'devices/browser'), browser));
  await assertFails(setDoc(doc(stranger, 'devices/browser'), browser));
  await assertFails(setDoc(doc(player, 'devices/phone'), { ...phone, role: 'admin' }));
  await assertFails(getDoc(doc(coach, 'devices/phone')));
  await assertFails(getDocs(collection(player, 'devices')));
  await assertFails(deleteDoc(doc(player, 'devices/phone')));
});
