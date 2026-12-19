import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Timestamp } from 'firebase-admin/firestore';
import { matchDocuments, trainingDocuments } from '../seed/calendar.mjs';
import { answerChanged, changedFields, formatDate, responseNotice, tokensFor, trainingNotices } from '../lib/notices.js';

const at = (iso) => Timestamp.fromDate(new Date(iso));

const training = {
  title: 'Serve day',
  date: at('2026-12-22T18:00:00Z'),
  place: 'Echternach gym',
  drillIds: ['a', 'b'],
  calledIds: ['p1', 'p2'],
};

test('la fecha sale en inglés americano y con la hora de Luxemburgo', () => {
  assert.equal(formatDate(training.date), 'Tue, Dec 22, 7:00 PM'); // invierno, UTC+1
  assert.equal(formatDate(at('2026-07-01T17:30:00Z')), 'Wed, Jul 1, 7:30 PM'); // verano, UTC+2
});

test('detecta cada campo que cambia', () => {
  const changes = (change) => changedFields(training, { ...training, ...change });
  assert.deepEqual(changes({ title: 'Block day' }), ['title']);
  assert.deepEqual(changes({ date: at('2026-12-23T18:00:00Z') }), ['date']);
  assert.deepEqual(changes({ place: 'Beach' }), ['place']);
  assert.deepEqual(changes({ drillIds: ['b', 'a'] }), ['drills']);
  assert.deepEqual(changes({ calledIds: ['p1'] }), ['players']);
});

test('no cuentan las notas, la misma fecha en otro objeto ni el orden de las convocadas', () => {
  const after = { ...training, notes: 'Bring water', date: at('2026-12-22T18:00:00Z'), calledIds: ['p2', 'p1'] };
  assert.deepEqual(changedFields(training, after), []);
  assert.deepEqual(trainingNotices(training, after), []);
  assert.deepEqual(trainingNotices(training, { ...training, updatedAt: at('2026-12-20T10:00:00Z') }), []);
});

test('al crear: convocatoria a las jugadoras y aviso al entrenador', () => {
  assert.deepEqual(trainingNotices(undefined, training), [
    {
      to: ['p1', 'p2'],
      title: "You're called up: Serve day",
      body: 'Tue, Dec 22, 7:00 PM · Echternach gym. Can you make it?',
    },
    {
      to: 'coach',
      title: 'Training created: Serve day',
      body: 'Tue, Dec 22, 7:00 PM · Echternach gym. Players called up: 2',
    },
  ]);
});

test('un entrenamiento sin convocadas es un borrador: no avisa hasta que se convoca a alguien', () => {
  const draft = { ...training, drillIds: [], calledIds: [] };
  assert.deepEqual(trainingNotices(undefined, draft), []);
  const [added] = trainingNotices(draft, training);
  assert.deepEqual(added.to, ['p1', 'p2']);
  assert.equal(added.title, "You're called up: Serve day");
});

test('al editar: las nuevas reciben la convocatoria y las que ya estaban, el cambio', () => {
  const after = { ...training, place: 'Beach', calledIds: ['p2', 'p3'] };
  const [added, stayed, coach] = trainingNotices(training, after);
  assert.deepEqual(added.to, ['p3']);
  assert.equal(added.title, "You're called up: Serve day");
  assert.deepEqual(stayed.to, ['p2']); // p1 ya no está convocada y no recibe nada
  assert.equal(stayed.title, 'Training updated: Serve day');
  assert.equal(stayed.body, 'Tue, Dec 22, 7:00 PM · Beach. Changed: place, players');
  assert.equal(coach.to, 'coach');
  assert.equal(coach.title, stayed.title);
});

test('al borrar un entrenamiento no se avisa', () => {
  assert.deepEqual(trainingNotices(training, undefined), []);
});

test('una respuesta solo avisa si es nueva o cambia', () => {
  const going = { answer: 'going' };
  const notGoing = { answer: 'notGoing' };
  assert.equal(answerChanged(undefined, going), true);
  assert.equal(answerChanged(going, notGoing), true);
  assert.equal(answerChanged(going, { answer: 'going' }), false);
  assert.equal(answerChanged(going, undefined), false);
});

test('el texto de la respuesta', () => {
  assert.deepEqual(responseNotice('Mia Laurent', { answer: 'going' }, training), {
    to: 'coach',
    title: 'Mia Laurent is going',
    body: 'Serve day · Tue, Dec 22, 7:00 PM',
  });
  assert.equal(responseNotice('Mia Laurent', { answer: 'notGoing' }, training).title, "Mia Laurent can't go");
});

test('elige los dispositivos según el destino', () => {
  const devices = [
    { token: 't1', role: 'player', playerId: 'p1' },
    { token: 't1-tablet', role: 'player', playerId: 'p1' },
    { token: 't2', role: 'player', playerId: 'p2' },
    { token: 't-none', role: 'player', playerId: null },
    { token: 't-coach', role: 'coach', playerId: null },
  ];
  assert.deepEqual(tokensFor(['p1'], devices), ['t1', 't1-tablet']);
  assert.deepEqual(tokensFor('coach', devices), ['t-coach']);
  assert.deepEqual(tokensFor([], devices), []);
});

test('el fichero de jugadoras tiene 12, sin ids ni números repetidos', async () => {
  const players = JSON.parse(await readFile(new URL('../seed/players.json', import.meta.url), 'utf-8'));
  assert.equal(players.length, 12);
  assert.equal(new Set(players.map((p) => p.playerId)).size, 12);
  assert.equal(new Set(players.map((p) => p.number)).size, 12);
  for (const p of players) assert.deepEqual(Object.keys(p), ['playerId', 'name', 'number']);
});

test('el calendario tiene 4 partidos en sábado y 16 entrenamientos a su hora de Luxemburgo', async () => {
  const calendar = JSON.parse(await readFile(new URL('../seed/calendar.json', import.meta.url), 'utf-8'));
  const matches = matchDocuments(calendar);
  assert.equal(matches.length, 4);
  for (const { data } of matches) assert.equal(new Date(data.date).getUTCDay(), 6);

  const trainings = trainingDocuments(calendar);
  assert.equal(trainings.length, 16);
  const times = new Set(trainings.map(({ data }) => formatDate(Timestamp.fromDate(data.date)).replace(/, .*, /, ' ')));
  assert.deepEqual([...times], ['Tue 7:30 PM', 'Thu 6:00 PM']);
});
