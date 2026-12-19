// Carga un drill por su id para las pantallas de detalle y vídeo.
// Devuelve el drill (o null), si está cargando y si ha habido un error.
import { useEffect, useState } from 'react';
import { Drill } from '../models/drill';
import { getDrill } from '../services/drills';

export function useDrill(id: string) {
  const [drill, setDrill] = useState<Drill | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    // Si el usuario sale de la pantalla antes de que llegue la respuesta, no se toca el estado.
    let active = true;
    setLoading(true);
    getDrill(id)
      .then((d) => active && setDrill(d))
      .catch(() => active && setError(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  return { drill, loading, error };
}
