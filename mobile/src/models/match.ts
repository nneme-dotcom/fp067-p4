// Un partido del calendario de competición (colección `matches` de Firestore). Lo gestiona el entrenador en la web.
export interface Match {
  id: string;
  /** El día, como texto: «2027-01-16». */
  date: string;
  /** La hora, como texto: «19:00». Puede no saberse todavía. */
  time?: string;
  opponent: string;
  /** true si se juega en casa. */
  home: boolean;
  place?: string;
  /** Ids de las jugadoras convocadas. */
  calledIds: string[];
}
