// Los datos de un drill (colección `drills` de Firestore, la misma del P2).
// Los campos con `?` son opcionales.

/** Tipo de drill (para agrupar en la lista). */
export type DrillGroup = 'Warm-up' | 'Pepper' | 'Ball control' | 'Serve and receive' | 'Attack and defense' | 'Game';

export interface Drill {
  /** Lo pone Firestore al crear el documento. */
  id: string;
  name: string;
  objective: string;
  players: number;
  space: 'Full court' | 'Half court';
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
  /** URL absoluta del vídeo MP4 (lo abre el reproductor). */
  videoUrl?: string;
  /** URL absoluta de la imagen (un fotograma del vídeo). */
  image?: string;
  /** URL de la animación 3D: la app no la usa, enseña el vídeo. */
  animationUrl?: string;
  /** Drill que ya no se usa: se queda en Firestore para el P2, pero no sale en la app. */
  retired?: boolean;
}
