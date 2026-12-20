// Los entrenamientos y los partidos, con las respuestas de la jugadora. Lo usan el inicio y el calendario.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { TeamEvent, toEvents } from '../events';
import { Answer } from '../models/callUp';
import { getMatches } from '../services/matches';
import { getAnswer } from '../services/responses';
import { getTrainings } from '../services/trainings';
import { usePlayer } from '../PlayerContext';

/** `answer` es undefined si la jugadora no está convocada, y null si todavía no ha contestado. */
export type EventRow = { event: TeamEvent; answer?: Answer | null };

export function useEvents() {
  const { player, noticeCount } = usePlayer();
  const playerId = player?.id;
  const [rows, setRows] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  // Número de la última lectura. Si empieza otra (por ejemplo, de otra jugadora), la anterior se descarta.
  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    const thisLoad = ++lastLoad.current;
    try {
      const events = toEvents(...(await Promise.all([getTrainings(), getMatches()])));
      const next = await Promise.all(
        events.map(async (event) => {
          const called = playerId !== undefined && event.calledIds.includes(playerId);
          return { event, answer: called ? await getAnswer(event.kind, event.id, playerId) : undefined };
        }),
      );
      if (thisLoad !== lastLoad.current) return;
      setRows(next);
      setError(false);
    } catch {
      if (thisLoad !== lastLoad.current) return;
      setError(true);
    }
    setLoading(false);
  }, [playerId]);

  // Al cambiar de jugadora se quitan los datos de la anterior.
  useEffect(() => {
    setRows([]);
    setLoading(true);
  }, [playerId]);

  // Se lee cada vez que se vuelve a la pantalla (así se ve la respuesta que se acaba de dar)
  // y cuando llega un aviso con la app abierta.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, noticeCount]),
  );

  function retry() {
    setLoading(true);
    load();
  }

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return { rows, loading, error, refreshing, refresh, retry };
}
