// Funciones puras: deciden qué ha cambiado, a quién se avisa y qué dice el mensaje.
// No leen ni escriben nada, así que se pueden probar sin Firebase.
import type { Timestamp } from 'firebase-admin/firestore';
import type { Device, Notice, Training, TrainingResponse } from './models.js';

// El servidor trabaja en UTC: sin la zona horaria, las horas saldrían mal.
const TIME_ZONE = 'Europe/Luxembourg';

export function formatDate(date: Timestamp): string {
  return date
    .toDate()
    .toLocaleString('en-US', {
      timeZone: TIME_ZONE,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
    .replace(/\s/g, ' '); // Node pone un espacio especial antes de AM/PM
}

// Lo que ha cambiado en un entrenamiento. Las notas no cuentan: no generan aviso.
export function changedFields(before: Training, after: Training): string[] {
  const changes: string[] = [];
  if (before.title !== after.title) changes.push('title');
  if (before.date.toMillis() !== after.date.toMillis()) changes.push('date');
  if (before.place !== after.place) changes.push('place');
  // En los drills importa el orden; en las convocadas no
  if (!sameList(before.drillIds, after.drillIds)) changes.push('drills');
  if (!sameList([...before.calledIds].sort(), [...after.calledIds].sort())) changes.push('players');
  return changes;
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

// Avisos al crear o editar un entrenamiento. Lista vacía = no se avisa a nadie.
export function trainingNotices(before: Training | undefined, after: Training | undefined): Notice[] {
  if (!after) return []; // borrado

  const when = `${formatDate(after.date)} · ${after.place}`;
  const callUp = (to: string[]): Notice => ({
    to,
    title: `You're called up: ${after.title}`,
    body: `${when}. Can you make it?`,
  });

  if (!before) {
    // Sin convocadas es un borrador del calendario: todavía no hay nada que avisar
    if (after.calledIds.length === 0) return [];

    const coachNotice: Notice = {
      to: 'coach',
      title: `Training created: ${after.title}`,
      body: `${when}. Players called up: ${after.calledIds.length}`,
    };
    return [callUp(after.calledIds), coachNotice];
  }

  const changes = changedFields(before, after);
  if (changes.length === 0) return [];

  // Las nuevas reciben la convocatoria; las que ya estaban, el cambio
  const added = after.calledIds.filter((id) => !before.calledIds.includes(id));
  const stayed = after.calledIds.filter((id) => before.calledIds.includes(id));
  const update = {
    title: `Training updated: ${after.title}`,
    body: `${when}. Changed: ${changes.join(', ')}`,
  };
  return [callUp(added), { to: stayed, ...update }, { to: 'coach', ...update }];
}

// ¿Hay que avisar de esta respuesta? Solo si es nueva o si la jugadora ha cambiado de opinión.
export function answerChanged(
  before: TrainingResponse | undefined,
  after: TrainingResponse | undefined,
): after is TrainingResponse {
  return after !== undefined && before?.answer !== after.answer;
}

export function responseNotice(playerName: string, response: TrainingResponse, training: Training): Notice {
  const text = response.answer === 'going' ? 'is going' : "can't go";
  return {
    to: 'coach',
    title: `${playerName} ${text}`,
    body: `${training.title} · ${formatDate(training.date)}`,
  };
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
