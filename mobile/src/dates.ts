// Fechas en el formato de la interfaz (inglés americano), por ejemplo «Mon, Dec 21 · 7:30 PM».
import { Timestamp } from 'firebase/firestore/lite';

export function formatDay(date: Timestamp) {
  return date.toDate().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatTime(date: Timestamp) {
  return date.toDate().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
