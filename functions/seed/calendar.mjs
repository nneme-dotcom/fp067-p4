// Convierte calendar.json y sessions.json en documentos de Firestore. No lee ni escribe nada: así se puede probar.

// Luxemburgo va una hora por delante de UTC en invierno, y el calendario es de enero y febrero
const WINTER_OFFSET = '+01:00';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Los partidos. El id es la fecha: si se cargan dos veces, no se repiten. */
export function matchDocuments({ matches }) {
  return matches.map((match) => ({ id: match.date, data: { ...match, calledIds: [] } }));
}

// Cada entrenamiento dura dos horas: los drills suman 105 minutos y el resto se explica en las notas
const CLOSING = 'Last 5 minutes: cool-down. Another 10 are for water breaks and setup.';

/**
 * Un entrenamiento por cada martes y jueves, con las sesiones en orden: al llegar a la última se vuelve
 * a la primera. Van sin convocadas: las elige el entrenador.
 */
export function trainingDocuments({ trainings }, sessions) {
  const documents = [];
  for (let day = Date.parse(trainings.from); day <= Date.parse(trainings.to); day += DAY_MS) {
    const slot = trainings.weekly.find(({ weekday }) => weekday === new Date(day).getUTCDay());
    if (!slot) continue;
    const session = sessions[documents.length % sessions.length];
    const id = new Date(day).toISOString().slice(0, 10);
    documents.push({
      id,
      data: {
        title: session.title,
        date: new Date(`${id}T${slot.start}:00${WINTER_OFFSET}`),
        place: trainings.place,
        notes: [`Until ${slot.end}`, `Goal: ${session.goal}`, session.game, CLOSING].filter(Boolean).join('\n'),
        drillIds: session.drills.map(({ id }) => id),
        drillMinutes: session.drills.map(({ minutes }) => minutes),
        calledIds: [],
      },
    });
  }
  return documents;
}
