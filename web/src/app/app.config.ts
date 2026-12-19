import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { connectFirestoreEmulator, getFirestore, provideFirestore } from '@angular/fire/firestore';
import { getMessaging, provideMessaging } from '@angular/fire/messaging';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { EMULATOR, USES_EMULATOR } from './emulator';
import firebaseConfig from './firebase.config.json';

export function createAppConfig(usesEmulator: boolean): ApplicationConfig {
  return {
    providers: [
      provideBrowserGlobalErrorListeners(),
      { provide: USES_EMULATOR, useValue: usesEmulator },
      // Los parámetros de la dirección (por ejemplo, el id) llegan a la página como un input
      provideRouter(
        routes,
        withComponentInputBinding(),
        withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
      ),
      provideFirebaseApp(() => initializeApp(firebaseConfig)),
      provideFirestore(() => {
        const firestore = getFirestore();
        if (usesEmulator) {
          const [host, port] = EMULATOR.split(':');
          connectFirestoreEmulator(firestore, host, Number(port));
        }
        return firestore;
      }),
      // Los avisos usan siempre el Firebase real: no se pueden emular
      provideMessaging(() => getMessaging()),
    ],
  };
}
