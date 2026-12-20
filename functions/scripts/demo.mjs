// Arranca en este PC los emuladores de Firestore, Functions y Auth y carga los datos iniciales.
// Uso, desde la raíz: npm run demo. Se para con Ctrl+C, y entonces guarda los datos.
// Con --clean empieza con los datos iniciales y no guarda nada.
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

const keepData = !process.argv.includes('--clean');

const emulators = spawn(
  process.execPath,
  [
    path('../node_modules/firebase-tools/lib/bin/firebase.js'),
    'emulators:start',
    '--only=functions,firestore,auth',
    // El id es el real porque los tokens de FCM son de ese proyecto. Los datos no: las
    // funciones no arrancan si no hay emulador de Firestore (ver src/index.ts).
    '--project=vbe-eagles-p4',
    // Los datos de la última vez
    ...(keepData ? ['--import=.emulator-data', '--export-on-exit=.emulator-data'] : []),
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
