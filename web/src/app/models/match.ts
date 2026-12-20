/** Un partido del calendario (colección `matches`). */
export interface Match {
  id: string;
  /** El día, como texto: "2027-01-16". */
  date: string;
  /** La hora de Luxemburgo, como texto: "19:00". Puede no saberse todavía. */
  time?: string;
  opponent: string;
  /** True si se juega en casa. */
  home: boolean;
  place?: string;
  /** Los ids de las jugadoras convocadas. */
  calledIds: string[];
}

/** Lo que sale del formulario. La hora y el lugar pueden ir vacíos. */
export interface MatchData {
  date: string;
  time: string;
  opponent: string;
  home: boolean;
  place: string;
  calledIds: string[];
}

/** El rival, como se dice en los calendarios: «vs» en casa y «at» fuera. */
export const matchName = ({ home, opponent }: Match) => `${home ? 'vs' : 'at'} ${opponent}`;

/** La fecha de un partido, para el pipe `date`. Sin hora se pone el mediodía. */
export const matchDate = ({ date, time }: Match) => `${date}T${time ?? '12:00'}`;
