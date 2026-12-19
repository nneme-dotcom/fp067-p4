// Conexión con Firestore. En el P4 los datos (jugadoras, entrenamientos, respuestas y dispositivos)
// están en el emulador de Firebase, que se ejecuta en el ordenador junto con las Cloud Functions.
// Para los datos sigo usando el SDK de JavaScript, como en el P3: Firestore Lite hace lecturas y
// escrituras sueltas, sin tiempo real, y es más ligero. Los avisos push sí necesitan código nativo:
// de eso se encarga @react-native-firebase/messaging, que se configura con google-services.json
// y usa el Firebase real (los push no se pueden emular).
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore/lite';

// Dirección del ordenador vista desde el dispositivo. Es lo único que cambia según dónde se pruebe:
//   10.0.2.2   en el emulador de Android (valor por defecto)
//   127.0.0.1  en un teléfono por USB, después de ejecutar: adb reverse tcp:8180 tcp:8180
// Se puede cambiar sin tocar el código, con la variable de entorno EXPO_PUBLIC_FIRESTORE_HOST.
const FIRESTORE_HOST = process.env.EXPO_PUBLIC_FIRESTORE_HOST ?? '10.0.2.2';
const FIRESTORE_PORT = 8180;

// Estos datos son públicos: van en cualquier app web de Firebase.
const firebaseConfig = {
  apiKey: 'AIzaSyCSdDusyGXa5uLM08nuYZ3wfVGc52SgzgI',
  authDomain: 'fp451-9b6d0.firebaseapp.com',
  projectId: 'fp451-9b6d0',
  storageBucket: 'fp451-9b6d0.firebasestorage.app',
  messagingSenderId: '1085320779545',
  appId: '1:1085320779545:web:cf07130c566b7d503f5788',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
connectFirestoreEmulator(db, FIRESTORE_HOST, FIRESTORE_PORT);
