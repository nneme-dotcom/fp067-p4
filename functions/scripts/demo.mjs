// Arranca en este PC los emuladores de Firestore y Functions y carga los datos iniciales.
// Uso, desde la raíz: npm run demo. Se para con Ctrl+C, y entonces guarda los datos.
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

const emulators = spawn(
  process.execPath,
  [
    path('../node_modules/firebase-tools/lib/bin/firebase.js'),
    'emulators:start',
    '--only=functions,firestore',
    '--config=firebase.emulators.json',
    // El id es el real porque los tokens de FCM son de ese proyecto. Los datos no: las
    // funciones no arrancan si no hay emulador de Firestore (ver src/index.ts).
    '--project=fp451-9b6d0',
    '--import=.emulator-data', // los datos de la última vez
    '--export-on-exit=.emulator-data',
  ],
  { cwd: path('../../'), stdio: 'inherit' },
);
emulators.on('exit', (code) => process.exit(code ?? 0));

// Ctrl+C también le llega al emulador. Aquí solo se espera a que termine de guardar los datos.
process.on('SIGINT', () => {});

const ready = () =>
  fetch('http://127.0.0.1:8180').then(
    (response) => response.ok,
    () => false,
  );
while (!(await ready())) await wait(500);

spawn(process.execPath, [path('../seed/load-data.mjs')], { stdio: 'inherit' });
