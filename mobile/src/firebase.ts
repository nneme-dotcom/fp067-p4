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
  apiKey: 'AIzaSyCmCBd_4B_XCIRzLSFT3xl8PBf7XDQ92JE',
  authDomain: 'vbe-eagles-p4.firebaseapp.com',
  projectId: 'vbe-eagles-p4',
  storageBucket: 'vbe-eagles-p4.firebasestorage.app',
  messagingSenderId: '959201487832',
  appId: '1:959201487832:web:2c1d122424379daeb0e0ad',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
if (EMULATOR_HOST) connectFirestoreEmulator(db, EMULATOR_HOST, EMULATOR_PORT);
