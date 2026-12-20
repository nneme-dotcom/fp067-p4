import type { Timestamp } from 'firebase-admin/firestore';

// Los documentos de Firestore que usan las funciones

export interface Training {
  title: string;
  date: Timestamp;
  place: string;
  notes?: string;
  drillIds: string[];
  drillMinutes: number[]; // los minutos de cada drill, en el mismo orden
  calledIds: string[];
}

export interface Match {
  date: string; // "2027-01-16"
  time?: string; // "19:00", hora de Luxemburgo
  opponent: string;
  home: boolean;
  place?: string;
  calledIds: string[];
}

// La respuesta de una jugadora a un entrenamiento o a un partido
export interface CallUpResponse {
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
