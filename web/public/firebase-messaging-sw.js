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
  apiKey: 'AIzaSyCSdDusyGXa5uLM08nuYZ3wfVGc52SgzgI',
  authDomain: 'fp451-9b6d0.firebaseapp.com',
  projectId: 'fp451-9b6d0',
  storageBucket: 'fp451-9b6d0.firebasestorage.app',
  messagingSenderId: '1085320779545',
  appId: '1:1085320779545:web:cf07130c566b7d503f5788',
});

firebase.messaging();
