// Los días del calendario son texto, «2027-01-16»: se comparan y se ordenan sin mirar la hora.

export function toDay(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** La fecha de un día. A mediodía: así el cambio de hora nunca lo mueve al día de al lado. */
export const toDate = (day: string) => new Date(`${day}T12:00:00`);

export function addDays(day: string, count: number): string {
  const date = toDate(day);
  date.setDate(date.getDate() + count);
  return toDay(date);
}

/** El lunes de la semana de un día. */
export const mondayOf = (day: string) => addDays(day, -((toDate(day).getDay() + 6) % 7));
