// La jugadora que usa la app, compartida con todas las pantallas sin pasarla de una en una.
// El valor lo pone App.tsx, que también la guarda en el móvil y registra el token a su nombre.
import { createContext, useContext } from 'react';
import { Player } from './models/player';

/** Cómo está el registro de los avisos: en marcha, sin permiso o con un fallo. */
export type PushStatus = 'pending' | 'ready' | 'denied' | 'error';

type PlayerContextValue = {
  player: Player | null;
  choosePlayer: (player: Player) => void;
  pushStatus: PushStatus;
  retryPush: () => void;
};

export const PlayerContext = createContext<PlayerContextValue>({
  player: null,
  choosePlayer: () => {},
  pushStatus: 'pending',
  retryPush: () => {},
});

export const usePlayer = () => useContext(PlayerContext);
