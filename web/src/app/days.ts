import { formatDate } from '@angular/common';

// Los días del calendario se guardan como texto, «2027-01-16»: se comparan y se ordenan sin mirar la hora.

export const toDay = (date: Date): string => formatDate(date, 'yyyy-MM-dd', 'en-US');

/** La fecha de un día. A mediodía: así el cambio de hora nunca lo mueve al día de al lado. */
export const toDate = (day: string): Date => new Date(`${day}T12:00`);

export function addDays(day: string, count: number): string {
  const date = toDate(day);
  date.setDate(date.getDate() + count);
  return toDay(date);
}

/** El lunes de la semana de un día. */
export const mondayOf = (day: string): string => addDays(day, -((toDate(day).getDay() + 6) % 7));
