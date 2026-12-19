/** El emulador no ha contestado a tiempo. */
export class TimeoutError extends Error {}

/**
 * Espera como mucho 8 segundos. Sin conexión, Firestore no da error al escribir: se queda esperando,
 * y la página no sabría qué decir. La escritura sigue pendiente y se envía si vuelve la conexión.
 */
export function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError('No answer from Firestore')), 8000);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}
