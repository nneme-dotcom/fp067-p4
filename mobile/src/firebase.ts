// Conexión con Firestore. Para los datos sigo usando el SDK de JavaScript, como en el P3: Firestore Lite
// hace lecturas y escrituras sueltas, sin tiempo real, y es más ligero. Los avisos push sí necesitan código
// nativo: de eso se encarga @react-native-firebase/messaging, que se configura con google-services.json.
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore/lite';

// La app usa el Firebase real. Para hacer pruebas con el emulador del ordenador se pone su dirección
// en la variable de entorno EXPO_PUBLIC_FIRESTORE_HOST, sin tocar el código:
//   10.0.2.2   desde el emulador de Android
//   127.0.0.1  desde un teléfono por USB, después de ejecutar: adb reverse tcp:8180 tcp:8180
const EMULATOR_HOST = process.env.EXPO_PUBLIC_FIRESTORE_HOST;
const EMULATOR_PORT = 8180;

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
if (EMULATOR_HOST) connectFirestoreEmulator(db, EMULATOR_HOST, EMULATOR_PORT);
