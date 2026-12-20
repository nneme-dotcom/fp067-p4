/** Dónde se hace el drill. */
export type Space = 'Full court' | 'Half court';

/** Las opciones en orden, para el desplegable. */
export const SPACES: readonly Space[] = ['Full court', 'Half court'];

/** Los grupos de la lista, los mismos que en la app móvil. */
export type DrillGroup = 'Warm-up' | 'Pepper' | 'Ball control' | 'Serve and receive' | 'Attack and defense' | 'Game';

/** El orden en el que se enseñan. */
export const GROUPS: readonly DrillGroup[] = [
  'Warm-up',
  'Pepper',
  'Ball control',
  'Serve and receive',
  'Attack and defense',
  'Game',
];

/** Aquí van los drills que no tienen grupo. */
export const OTHER_GROUP = 'Other';

/**
 * Los datos de un drill. Los campos con `?` son opcionales.
 * En los textos largos, cada línea es un paso o un punto.
 */
export interface Drill {
  /** El id del documento en Firestore. */
  id: string;
  name: string;
  objective: string;
  players: number;
  space: Space;
  description: string;
  group?: DrillGroup;
  /** Fundamento principal que se trabaja (Pass, Serve, Attack…). */
  focus?: string;
  /** Puntos clave: uno por línea. */
  cues?: string;
  /** Material que hace falta. */
  equipment?: string;
  fixedRoles?: string;
  rotating?: string;
  /** Cada línea es un paso. */
  sequence?: string;
  rotation?: string;
  /** Variantes y progresiones: una por línea. */
  progressions?: string;
  /** Enlace a la animación 3D. */
  animationUrl?: string;
  /** Enlace a la imagen (un fotograma del vídeo). */
  image?: string;
  /** Enlace al vídeo MP4. */
  videoUrl?: string;
  /** Drill que ya no se usa: sigue en Firestore, pero no sale en la lista. */
  retired?: boolean;
}
