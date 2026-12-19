// Una jugadora del equipo (colección `players` de Firestore). Son nombres ficticios.
export interface Player {
  /** Lo pone Firestore al crear el documento. */
  id: string;
  name: string;
  /** Dorsal. */
  number: number;
}
