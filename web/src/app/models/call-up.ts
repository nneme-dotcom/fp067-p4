/** A qué se convoca. Es también el nombre de la colección y de la página: /trainings/… y /matches/… */
export type CallUpKind = 'trainings' | 'matches';

export type Answer = 'going' | 'notGoing';

/** La respuesta de una jugadora (subcolección `responses`). El id es el de la jugadora. */
export interface CallUpResponse {
  id: string;
  answer: Answer;
}
