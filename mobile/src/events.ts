// Un entrenamiento o un partido, con lo que se enseña en las listas y en el calendario.
// Así las pantallas los tratan igual y los pueden mezclar por fecha.
import { matchDate, matchName, formatDay, formatTime } from './dates';
import { toDate, toDay } from './days';
import { CallUpKind } from './models/callUp';
import { Match } from './models/match';
import { Training } from './models/training';

export type TeamEvent = {
  kind: CallUpKind;
  id: string;
  /** El día, como texto: «2027-01-16». */
  day: string;
  /** Cuándo se da por pasado, en milisegundos. También sirve para ordenar. */
  endsAt: number;
  dayText: string;
  timeText: string;
  title: string;
  place: string;
  calledIds: string[];
};

// Un entrenamiento dura dos horas.
const TRAINING_MS = 2 * 60 * 60 * 1000;

export function trainingEvent(training: Training): TeamEvent {
  return {
    kind: 'trainings',
    id: training.id,
    day: toDay(training.date.toDate()),
    endsAt: training.date.toMillis() + TRAINING_MS,
    dayText: formatDay(training.date),
    timeText: formatTime(training.date),
    title: training.title,
    place: training.place,
    calledIds: training.calledIds,
  };
}

export function matchEvent(match: Match): TeamEvent {
  return {
    kind: 'matches',
    id: match.id,
    day: match.date,
    // Un partido se da por pasado al acabar el día: la hora puede no saberse.
    endsAt: toDate(match.date).setHours(23, 59),
    dayText: matchDate(match, { weekday: 'short', month: 'short', day: 'numeric' }),
    timeText: match.time ? matchDate(match, { hour: 'numeric', minute: '2-digit' }) : 'Time to be confirmed',
    title: `Match ${matchName(match)}`,
    place: match.place ?? (match.home ? 'Home' : 'Away'),
    calledIds: match.calledIds,
  };
}

/** Los entrenamientos y los partidos juntos, por fecha. */
export function toEvents(trainings: Training[], matches: Match[]): TeamEvent[] {
  return [...trainings.map(trainingEvent), ...matches.map(matchEvent)].sort((a, b) => a.endsAt - b.endsAt);
}
