// Las pantallas del Stack y lo que recibe cada una.
// Las pantallas reciben solo el id: así un aviso puede abrir un entrenamiento sabiendo nada más que su id.
export type RootStackParamList = {
  /** Mis entrenamientos (pantalla de inicio). */
  Trainings: undefined;
  /** Elegir quién soy. */
  ChoosePlayer: undefined;
  /** Un entrenamiento. `openedAt` cambia cada vez que se abre desde un aviso, para volver a leerlo. */
  Training: { id: string; openedAt?: number };
  /** Calendario de partidos. */
  Calendar: undefined;
  /** Biblioteca de drills. */
  Drills: undefined;
  /** Un drill. */
  Detail: { id: string };
  /** El vídeo de un drill. */
  Video: { id: string };
};
