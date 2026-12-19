// Guarda en Firestore el token de este móvil, para que las Cloud Functions sepan a dónde mandar los avisos.
import { doc, serverTimestamp, setDoc } from 'firebase/firestore/lite';
import { db } from '../firebase';

/**
 * El id del documento es el propio token. Si se cambia de jugadora en el mismo móvil,
 * se escribe encima y los avisos pasan a ser los de la nueva.
 */
export function saveDevice(token: string, playerId: string): Promise<void> {
  return setDoc(doc(db, 'devices', token), {
    platform: 'android',
    role: 'player',
    playerId,
    updatedAt: serverTimestamp(),
  });
}
