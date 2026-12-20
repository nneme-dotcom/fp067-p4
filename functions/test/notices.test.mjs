import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Timestamp } from 'firebase-admin/firestore';
import { matchDocuments, trainingDocuments } from '../seed/calendar.mjs';
import {
  answerChanged,
  changedFields,
  changedMatchFields,
  formatDate,
  formatMatchDate,
  matchNotices,
  responseNotice,
  tokensFor,
  trainingNotices,
} from '../lib/notices.js';

const readSeed = async (name) => JSON.parse(await readFile(new URL(`../seed/${name}`, import.meta.url), 'utf-8'));

const at = (iso) => Timestamp.fromDate(new Date(iso));

const training = {
  title: 'Serve day',
  date: at('2026-12-22T18:00:00Z'),
  place: 'Echternach gym',
  drillIds: ['a', 'b'],
  drillMinutes: [10, 20],
  calledIds: ['p1', 'p2'],
};
const match = { date: '2027-01-23', opponent: 'Stroossen 2', home: true, calledIds: ['p1', 'p2'] };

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
  assert.deepEqual(changes({ drillMinutes: [10, 25] }), ['drills']);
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
  const draft = { ...training, drillIds: [], drillMinutes: [], calledIds: [] };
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

test('la fecha de un partido, con hora y sin ella', () => {
  assert.equal(formatMatchDate(match), 'Sat, Jan 23');
  assert.equal(formatMatchDate({ ...match, time: '19:00' }), 'Sat, Jan 23, 7:00 PM');
});

test('detecta cada campo que cambia en un partido', () => {
  const changes = (change) => changedMatchFields(match, { ...match, ...change });
  assert.deepEqual(changes({ opponent: 'Bissen 2' }), ['opponent']);
  assert.deepEqual(changes({ home: false }), ['opponent']);
  assert.deepEqual(changes({ date: '2027-01-24' }), ['date']);
  assert.deepEqual(changes({ time: '19:00', place: 'Lycée' }), ['time', 'place']);
  assert.deepEqual(changes({ calledIds: ['p2', 'p1'] }), []);
});

test('convocar a un partido avisa a las jugadoras y al entrenador', () => {
  const draft = { ...match, calledIds: [] };
  assert.deepEqual(matchNotices(undefined, draft), []);
  const [added, , coach] = matchNotices(draft, match);
  assert.deepEqual(added, {
    to: ['p1', 'p2'],
    title: "You're called up: match vs Stroossen 2",
    body: 'Sat, Jan 23. Can you make it?',
  });
  assert.equal(coach.title, 'Match updated: vs Stroossen 2');
  assert.deepEqual(matchNotices(undefined, { ...match, home: false, place: 'Esch' })[1], {
    to: 'coach',
    title: 'Match created: at Stroossen 2',
    body: 'Sat, Jan 23 · Esch. Players called up: 2',
  });
  assert.deepEqual(matchNotices(match, undefined), []);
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
  assert.deepEqual(responseNotice('Mia Laurent', { answer: 'going' }, 'Serve day'), {
    to: 'coach',
    title: 'Mia Laurent is going',
    body: 'Serve day',
  });
  assert.equal(responseNotice('Mia Laurent', { answer: 'notGoing' }, 'Serve day').title, "Mia Laurent can't go");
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
  const players = await readSeed('players.json');
  assert.equal(players.length, 12);
  assert.equal(new Set(players.map((p) => p.playerId)).size, 12);
  assert.equal(new Set(players.map((p) => p.number)).size, 12);
  for (const p of players) assert.deepEqual(Object.keys(p), ['playerId', 'name', 'number']);
});

test('el calendario tiene 4 partidos en sábado y 16 entrenamientos a su hora de Luxemburgo', async () => {
  const calendar = await readSeed('calendar.json');
  const matches = matchDocuments(calendar);
  assert.equal(matches.length, 4);
  for (const { data } of matches) assert.equal(new Date(data.date).getUTCDay(), 6);

  const trainings = trainingDocuments(calendar, await readSeed('sessions.json'));
  assert.equal(trainings.length, 16);
  const times = new Set(trainings.map(({ data }) => formatDate(Timestamp.fromDate(data.date)).replace(/, .*, /, ' ')));
  assert.deepEqual([...times], ['Tue 7:30 PM', 'Thu 6:00 PM']);
});

test('cada sesión empieza con movilidad, acaba con 6 contra 6 y suma 105 minutos', async () => {
  const sessions = await readSeed('sessions.json');
  assert.equal(sessions.length, 6);
  for (const { title, drills } of sessions) {
    const ids = drills.map(({ id }) => id);
    assert.equal(ids[0], 'mobility', title);
    assert.ok(['sixes-pass-bonus', 'earn-the-rotation'].includes(ids.at(-1)), title);
    assert.ok(ids.some((id) => id.startsWith('ball-control')), title);
    // De 5 a 7 ejercicios, sin contar la movilidad
    assert.ok(ids.length >= 6 && ids.length <= 8, title);
    assert.equal(drills.reduce((total, { minutes }) => total + minutes, 0), 105, title);
  }

  // Con 16 entrenamientos y 6 sesiones, la séptima vuelve a ser la primera
  const trainings = trainingDocuments(await readSeed('calendar.json'), sessions).map(({ data }) => data);
  assert.equal(trainings[6].title, sessions[0].title);
  for (const { drillIds, drillMinutes } of trainings) assert.equal(drillIds.length, drillMinutes.length);
});
