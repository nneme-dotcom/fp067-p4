// Service worker de los avisos push. El navegador lo mantiene aunque la web esté cerrada.
// Cuando llega un aviso y la web no está a la vista, Firebase lo enseña como aviso del sistema.

// Al tocar el aviso se abre su entrenamiento. Tiene que ir antes de cargar Firebase:
// así se ejecuta primero y Firebase no se queda con el clic.
self.addEventListener('notificationclick', (event) => {
  // Firebase guarda el mensaje completo dentro del aviso, en FCM_MSG
  const trainingId = event.notification.data?.FCM_MSG?.data?.trainingId;
  if (!trainingId) return;

  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil(openTraining(trainingId));
});

async function openTraining(trainingId) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  // Las animaciones van en un iframe y también cuentan como ventana: buscamos la página
  const app = windows.find((client) => client.frameType === 'top-level');

  if (app) {
    // La web ya está abierta: la ponemos delante y le decimos qué entrenamiento abrir
    await app.focus();
    app.postMessage({ type: 'open-training', trainingId });
  } else {
    await self.clients.openWindow(`/trainings/${encodeURIComponent(trainingId)}`);
  }
}

// Las librerías salen de node_modules (ver "assets" en angular.json)
importScripts('/firebase/firebase-app-compat.js', '/firebase/firebase-messaging-compat.js');

// Los mismos datos que src/app/firebase.config.json: aquí no se puede importar ese fichero
firebase.initializeApp({
  apiKey: 'AIzaSyCmCBd_4B_XCIRzLSFT3xl8PBf7XDQ92JE',
  authDomain: 'vbe-eagles-p4.firebaseapp.com',
  projectId: 'vbe-eagles-p4',
  storageBucket: 'vbe-eagles-p4.firebasestorage.app',
  messagingSenderId: '959201487832',
  appId: '1:959201487832:web:2c1d122424379daeb0e0ad',
});

firebase.messaging();
