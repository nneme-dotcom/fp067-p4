import type { Timestamp } from 'firebase-admin/firestore';

// Los documentos de Firestore que usan las funciones

export interface Training {
  title: string;
  date: Timestamp;
  place: string;
  notes?: string;
  drillIds: string[];
  calledIds: string[];
}

export interface TrainingResponse {
  answer: 'going' | 'notGoing';
}

export interface Device {
  token: string; // es el id del documento
  role: 'coach' | 'player';
  playerId: string | null;
}

// Un aviso: a quién va y qué dice. `to` es 'coach' o la lista de jugadoras.
export interface Notice {
  to: 'coach' | string[];
  title: string;
  body: string;
}
