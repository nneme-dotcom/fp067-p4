// Lectura de las jugadoras y, guardada en el móvil, la que usa esta app.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, getDocs } from 'firebase/firestore/lite';
import { db } from '../firebase';
import { Player } from '../models/player';

// Nombre con el que se guarda la jugadora elegida en la memoria del dispositivo.
const STORAGE_KEY = 'player';

/** Todas las jugadoras, ordenadas por dorsal. */
export async function getPlayers(): Promise<Player[]> {
  const snapshot = await getDocs(collection(db, 'players'));
  const players = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Player);
  return players.sort((a, b) => a.number - b.number);
}

/** La jugadora elegida en este móvil, o null si todavía no se ha elegido. */
export async function loadSavedPlayer(): Promise<Player | null> {
  const text = await AsyncStorage.getItem(STORAGE_KEY);
  return text ? (JSON.parse(text) as Player) : null;
}

/** Guarda la jugadora elegida para no volver a preguntar al abrir la app. */
export function savePlayer(player: Player): Promise<void> {
  return AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(player));
}
