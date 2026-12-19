// Convierte calendar.json en documentos de Firestore. No lee ni escribe nada: así se puede probar.

// Luxemburgo va una hora por delante de UTC en invierno, y el calendario es de enero y febrero
const WINTER_OFFSET = '+01:00';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Los partidos. El id es la fecha: si se cargan dos veces, no se repiten. */
export function matchDocuments({ matches }) {
  return matches.map((match) => ({ id: match.date, data: match }));
}

/** Un entrenamiento por cada martes y jueves. Van sin drills ni convocadas: los completa el entrenador. */
export function trainingDocuments({ trainings }) {
  const documents = [];
  for (let day = Date.parse(trainings.from); day <= Date.parse(trainings.to); day += DAY_MS) {
    const session = trainings.weekly.find(({ weekday }) => weekday === new Date(day).getUTCDay());
    if (!session) continue;
    const id = new Date(day).toISOString().slice(0, 10);
    documents.push({
      id,
      data: {
        title: session.title,
        date: new Date(`${id}T${session.start}:00${WINTER_OFFSET}`),
        place: trainings.place,
        notes: session.notes,
        drillIds: [],
        calledIds: [],
      },
    });
  }
  return documents;
}
