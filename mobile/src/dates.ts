// Fechas en el formato de la interfaz (inglés americano), por ejemplo «Mon, Dec 21 · 7:30 PM».
import { Timestamp } from 'firebase/firestore/lite';
import { Match } from './models/match';

export function formatDay(date: Timestamp) {
  return date.toDate().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatTime(date: Timestamp) {
  return date.toDate().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** La hora en formato de 24, por ejemplo «19:30». */
export function formatDate24(date: Timestamp) {
  const d = date.toDate();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Una parte de la fecha de un partido, por ejemplo { weekday: 'short' } → «Sat». */
export function matchDate(match: Match, options: Intl.DateTimeFormatOptions) {
  // Sin hora se pone el mediodía: así el día es el mismo en cualquier zona horaria.
  return new Date(`${match.date}T${match.time ?? '12:00'}:00`).toLocaleString('en-US', options);
}

/** El rival, como se dice en los calendarios: «vs» en casa y «at» fuera. */
export const matchName = (match: Match) => `${match.home ? 'vs' : 'at'} ${match.opponent}`;
