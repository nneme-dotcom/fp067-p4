import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { connectAuthEmulator, getAuth, provideAuth } from '@angular/fire/auth';
import { connectFirestoreEmulator, getFirestore, provideFirestore } from '@angular/fire/firestore';
import { getMessaging, provideMessaging } from '@angular/fire/messaging';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { EMULATORS } from './emulator';
import firebaseConfig from './firebase.config.json';

export function createAppConfig(usesEmulator: boolean): ApplicationConfig {
  return {
    providers: [
      provideBrowserGlobalErrorListeners(),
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
          const [host, port] = EMULATORS.firestore.split(':');
          connectFirestoreEmulator(firestore, host, Number(port));
        }
        return firestore;
      }),
      provideAuth(() => {
        const auth = getAuth();
        // Sin el cartel que Firebase pone abajo, porque tapa los botones en el móvil
        if (usesEmulator) connectAuthEmulator(auth, `http://${EMULATORS.auth}`, { disableWarnings: true });
        return auth;
      }),
      // Los avisos usan siempre el Firebase real: no se pueden emular
      provideMessaging(() => getMessaging()),
    ],
  };
}
