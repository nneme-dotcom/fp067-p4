import { InjectionToken } from '@angular/core';
import emulatorConfig from './emulator.config.json';

/** La dirección del emulador de Firestore. Vacía = no usarlo nunca. */
export const EMULATOR = emulatorConfig.firestoreEmulator;

/**
 * True si la web trabaja con el emulador. Los entrenamientos, las jugadoras, las respuestas
 * y los dispositivos solo existen ahí. Sin él, la web solo lee los drills del Firestore real.
 */
export const USES_EMULATOR = new InjectionToken<boolean>('USES_EMULATOR');

/** Se llama antes de arrancar Angular: mira si el emulador está en marcha en este ordenador. */
export async function findEmulator(): Promise<boolean> {
  // Desde otra dirección (por ejemplo, CodeSandbox) no se puede llegar al emulador: ni se intenta
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!EMULATOR || !isLocal) return false;

  try {
    // "no-cors": no hace falta leer la respuesta, solo saber si contesta alguien
    await fetch(`http://${EMULATOR}`, { mode: 'no-cors', signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}
