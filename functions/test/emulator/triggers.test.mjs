// Escribe en el emulador de Firestore y comprueba qué avisos envían las funciones
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const PROJECT = 'demo-fp067-p4';
assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'Run it with: npm run test:emulator');
initializeApp({ projectId: PROJECT });
const db = getFirestore();

// Los avisos que las funciones han "enviado" en esta prueba
const sent = () =>
  readFileSync(process.env.SENT_FILE, 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));

const titleFor = (token) => sent().find((m) => m.tokens.includes(token))?.notification.title;

// Espera hasta que se cumpla la condición (las funciones tardan un poco en dispararse)
async function until(condition, what) {
  for (let i = 0; i < 300; i++) {
    if (await condition()) return;
    await wait(100);
  }
  assert.fail(`Timeout: ${what}. Sent: ${JSON.stringify(sent())}`);
}

// Espera a que lleguen los avisos y un segundo más, por si llega alguno que no debería
async function untilSent(count, what) {
  await until(() => sent().length >= count, what);
  await wait(1000);
  assert.equal(sent().length, count, what);
}

beforeEach(() => writeFileSync(process.env.SENT_FILE, ''));

const training = {
  title: 'Serve day',
  date: Timestamp.fromDate(new Date('2026-12-22T18:00:00Z')),
  place: 'Echternach gym',
  drillIds: ['a'],
  drillMinutes: [15],
  calledIds: ['player-01', 'player-02'],
  createdAt: Timestamp.now(),
  updatedAt: Timestamp.now(),
};
const ref = db.doc('trainings/t1');

test('el script copia los drills y carga las jugadoras, el calendario y el entrenador', async () => {
  execFileSync('node', [fileURLToPath(new URL('../../seed/load-data.mjs', import.meta.url)), PROJECT]);
  assert.ok((await db.collection('drills').get()).size > 0);
  assert.equal((await db.collection('players').get()).size, 12);
  assert.deepEqual((await db.doc('players/player-02').get()).data(), { name: 'Mia Laurent', number: 3 });
  assert.equal((await db.collection('matches').get()).size, 4);
  // Las sesiones solo pueden usar drills que existen y no están retirados
  const drills = new Map((await db.collection('drills').get()).docs.map((d) => [d.id, d.data()]));
  const trainings = await db.collection('trainings').get();
  assert.equal(trainings.size, 16);
  for (const id of trainings.docs.flatMap((d) => d.data().drillIds)) {
    assert.ok(drills.has(id) && !drills.get(id).retired, id);
  }
  assert.equal((await db.collection('coaches').get()).size, 1);
});

test('crear un entrenamiento avisa a las convocadas y al entrenador, y borra el token caducado', async () => {
  const device = (token, platform, role, playerId) =>
    db.doc(`devices/${token}`).set({ platform, role, playerId, updatedAt: Timestamp.now() });
  await device('phone-01', 'android', 'player', 'player-01');
  await device('expired-02', 'android', 'player', 'player-02');
  await device('phone-03', 'android', 'player', 'player-03');
  await device('web-coach', 'web', 'coach', null);

  await ref.set(training);
  await untilSent(2, 'two messages');

  const [players, coach] = sent();
  assert.deepEqual(players.tokens.sort(), ['expired-02', 'phone-01']);
  assert.deepEqual(players.data, { type: 'training', trainingId: 't1' });
  assert.equal(players.android.notification.channelId, 'trainings');
  assert.deepEqual(coach.tokens, ['web-coach']);

  await until(async () => !(await db.doc('devices/expired-02').get()).exists, 'expired token deleted');
  assert.equal((await db.collection('devices').get()).size, 3);
});

test('editar avisa del cambio y convoca a la nueva; cambiar solo las notas no avisa', async () => {
  await ref.update({ notes: 'Bring water' });
  await ref.update({ place: 'Beach', calledIds: ['player-01', 'player-03'] });
  await untilSent(3, 'three messages');

  assert.equal(titleFor('phone-03'), "You're called up: Serve day");
  assert.equal(titleFor('phone-01'), 'Training updated: Serve day');
  assert.equal(titleFor('web-coach'), 'Training updated: Serve day');
});

test('responder avisa solo al entrenador, y repetir la misma respuesta no avisa', async () => {
  const response = ref.collection('responses').doc('player-01');
  await response.set({ answer: 'going', answeredAt: Timestamp.now() });
  await untilSent(1, 'first answer');
  assert.deepEqual(sent()[0].tokens, ['web-coach']);
  assert.equal(sent()[0].notification.title, 'Clara Weiss is going');
  assert.deepEqual(sent()[0].data, { type: 'response', trainingId: 't1' });

  await response.set({ answer: 'going', answeredAt: Timestamp.now() });
  await response.set({ answer: 'notGoing', answeredAt: Timestamp.now() });
  await untilSent(2, 'second answer');
  assert.equal(sent()[1].notification.title, "Clara Weiss can't go");
});

test('un partido se convoca y se responde igual que un entrenamiento', async () => {
  const match = db.doc('matches/m1');
  await match.set({ date: '2027-01-23', opponent: 'Stroossen 2', home: true, calledIds: [] });
  await match.update({ calledIds: ['player-01'] });
  await untilSent(2, 'match call-up');
  assert.equal(titleFor('phone-01'), "You're called up: match vs Stroossen 2");
  assert.equal(titleFor('web-coach'), 'Match updated: vs Stroossen 2');
  assert.deepEqual(sent()[0].data, { type: 'match', matchId: 'm1' });

  await match.collection('responses').doc('player-01').set({ answer: 'going', answeredAt: Timestamp.now() });
  await untilSent(3, 'match answer');
  assert.deepEqual(sent()[2].tokens, ['web-coach']);
  assert.equal(sent()[2].notification.body, 'Match vs Stroossen 2 · Sat, Jan 23');
  assert.deepEqual(sent()[2].data, { type: 'response', matchId: 'm1' });
});

test('borrar un entrenamiento no avisa', async () => {
  await ref.delete();
  // Se crea otro después: cuando llegan sus dos avisos, el borrado ya ha pasado por la función
  await db.doc('trainings/t2').set({ ...training, title: 'Block day' });
  await untilSent(2, 'messages of the new training');
  assert.deepEqual(
    sent().map((m) => m.data.trainingId),
    ['t2', 't2'],
  );
});

test('un fallo del servidor de FCM no borra el dispositivo ni impide el aviso al entrenador', async () => {
  const broken = db.doc('devices/broken-04');
  await broken.set({ platform: 'android', role: 'player', playerId: 'player-04', updatedAt: Timestamp.now() });
  await db.doc('trainings/t3').set({ ...training, calledIds: ['player-04'] });
  await untilSent(2, 'messages with a server error');
  assert.ok((await broken.get()).exists);
  assert.equal(titleFor('web-coach'), 'Training created: Serve day');
});

test('la respuesta a un entrenamiento que no existe no avisa', async () => {
  await db.doc('trainings/missing/responses/player-01').set({ answer: 'going', answeredAt: Timestamp.now() });
  await untilSent(0, 'no messages');
});
