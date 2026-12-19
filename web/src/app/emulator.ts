import emulatorConfig from './emulator.config.json';

/** Las direcciones de los emuladores de Firebase. Si la de Firestore está vacía, no se usan nunca. */
export const EMULATORS = { firestore: emulatorConfig.firestoreEmulator, auth: emulatorConfig.authEmulator };

/**
 * Se llama antes de arrancar Angular: mira si el emulador está en marcha en este ordenador.
 * Si lo está, la web trabaja con él y se pueden hacer pruebas; si no, usa el Firebase real.
 */
export async function findEmulator(): Promise<boolean> {
  // Desde otra dirección (por ejemplo, CodeSandbox) no se puede llegar al emulador: ni se intenta
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!EMULATORS.firestore || !isLocal) return false;

  try {
    // "no-cors": no hace falta leer la respuesta, solo saber si contesta alguien
    await fetch(`http://${EMULATORS.firestore}`, { mode: 'no-cors', signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}
