// Lo que tienen en común un entrenamiento y un partido: las convocadas y sus respuestas.

/** A qué se convoca. Es también el nombre de la colección en Firestore. */
export type CallUpKind = 'trainings' | 'matches';

/** Respuesta de una jugadora. Si no hay documento en `responses`, todavía no ha contestado. */
export type Answer = 'going' | 'notGoing';
