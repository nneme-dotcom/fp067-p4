// Funciones puras: deciden qué ha cambiado, a quién se avisa y qué dice el mensaje.
// No leen ni escriben nada, así que se pueden probar sin Firebase.
import type { Timestamp } from 'firebase-admin/firestore';
import type { CallUpResponse, Device, Match, Notice, Training } from './models.js';

// El servidor trabaja en UTC: sin la zona horaria, las horas saldrían mal.
const TIME_ZONE = 'Europe/Luxembourg';

const DAY: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' };
const TIME: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };

function format(date: Date, options: Intl.DateTimeFormatOptions): string {
  return date.toLocaleString('en-US', options).replace(/\s/g, ' '); // Node pone un espacio especial antes de AM/PM
}

export function formatDate(date: Timestamp): string {
  return format(date.toDate(), { ...DAY, ...TIME, timeZone: TIME_ZONE });
}

// El día y la hora de un partido ya están escritos en hora de Luxemburgo: se leen y se enseñan sin cambiarlos.
export function formatMatchDate({ date, time }: Match): string {
  const day = new Date(`${date}T${time ?? '12:00'}:00Z`);
  return format(day, { ...DAY, ...(time ? TIME : {}), timeZone: 'UTC' });
}

export function matchName({ home, opponent }: Match): string {
  return `${home ? 'vs' : 'at'} ${opponent}`;
}

// Lo que ha cambiado en un entrenamiento. Las notas no cuentan: no generan aviso.
export function changedFields(before: Training, after: Training): string[] {
  const changes: string[] = [];
  if (before.title !== after.title) changes.push('title');
  if (before.date.toMillis() !== after.date.toMillis()) changes.push('date');
  if (before.place !== after.place) changes.push('place');
  // En los drills importan el orden y los minutos; en las convocadas, el orden no
  if (!sameList(before.drillIds, after.drillIds) || !sameList(before.drillMinutes, after.drillMinutes)) changes.push('drills');
  if (!samePlayers(before, after)) changes.push('players');
  return changes;
}

// Lo que ha cambiado en un partido.
export function changedMatchFields(before: Match, after: Match): string[] {
  const changes: string[] = [];
  if (matchName(before) !== matchName(after)) changes.push('opponent');
  if (before.date !== after.date) changes.push('date');
  if (before.time !== after.time) changes.push('time');
  if (before.place !== after.place) changes.push('place');
  if (!samePlayers(before, after)) changes.push('players');
  return changes;
}

function sameList<T>(a: T[], b: T[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

type CallUp = { calledIds: string[] };

function samePlayers(before: CallUp, after: CallUp): boolean {
  return sameList([...before.calledIds].sort(), [...after.calledIds].sort());
}

// Avisos al crear o editar un entrenamiento. Lista vacía = no se avisa a nadie.
export function trainingNotices(before: Training | undefined, after: Training | undefined): Notice[] {
  if (!after) return []; // borrado
  const text = { kind: 'Training', name: after.title, when: `${formatDate(after.date)} · ${after.place}` };
  return callUpNotices(before, after, before ? changedFields(before, after) : [], text);
}

// Lo mismo con un partido. La llamada se hace igual: cambian los textos.
export function matchNotices(before: Match | undefined, after: Match | undefined): Notice[] {
  if (!after) return [];
  const when = after.place ? `${formatMatchDate(after)} · ${after.place}` : formatMatchDate(after);
  const text = { kind: 'Match', name: matchName(after), when };
  return callUpNotices(before, after, before ? changedMatchFields(before, after) : [], text);
}

// A quién se avisa, igual para entrenamientos y partidos
function callUpNotices(
  before: CallUp | undefined,
  after: CallUp,
  changes: string[],
  { kind, name, when }: { kind: string; name: string; when: string },
): Notice[] {
  const callUp = (to: string[]): Notice => ({
    to,
    title: `You're called up: ${kind === 'Match' ? `match ${name}` : name}`,
    body: `${when}. Can you make it?`,
  });

  if (!before) {
    // Sin convocadas es un borrador del calendario: todavía no hay nada que avisar
    if (after.calledIds.length === 0) return [];

    const coachNotice: Notice = {
      to: 'coach',
      title: `${kind} created: ${name}`,
      body: `${when}. Players called up: ${after.calledIds.length}`,
    };
    return [callUp(after.calledIds), coachNotice];
  }

  if (changes.length === 0) return [];

  // Las nuevas reciben la convocatoria; las que ya estaban, el cambio
  const added = after.calledIds.filter((id) => !before.calledIds.includes(id));
  const stayed = after.calledIds.filter((id) => before.calledIds.includes(id));
  const update = {
    title: `${kind} updated: ${name}`,
    body: `${when}. Changed: ${changes.join(', ')}`,
  };
  return [callUp(added), { to: stayed, ...update }, { to: 'coach', ...update }];
}

// ¿Hay que avisar de esta respuesta? Solo si es nueva o si la jugadora ha cambiado de opinión.
export function answerChanged(
  before: CallUpResponse | undefined,
  after: CallUpResponse | undefined,
): after is CallUpResponse {
  return after !== undefined && before?.answer !== after.answer;
}

// `about` es a qué ha respondido: el entrenamiento o el partido, con su fecha
export function responseNotice(playerName: string, response: CallUpResponse, about: string): Notice {
  const text = response.answer === 'going' ? 'is going' : "can't go";
  return { to: 'coach', title: `${playerName} ${text}`, body: about };
}

// Los tokens de los dispositivos a los que va un aviso
export function tokensFor(to: Notice['to'], devices: Device[]): string[] {
  return devices
    .filter((device) =>
      to === 'coach'
        ? device.role === 'coach'
        : device.role === 'player' && device.playerId !== null && to.includes(device.playerId),
    )
    .map((device) => device.token);
}
