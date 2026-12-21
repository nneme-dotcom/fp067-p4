// Entorno de pruebas del entrenador: emuladores de Firebase con datos limpios, la web y, si está
// Android Studio, la app de las jugadoras en un móvil simulado. No usa la base de datos real.
// Uso, desde la raíz: npm run demo:coach. Se para con Ctrl+C.
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const WEB = 'http://localhost:4200';
const EMULATORS = 'http://127.0.0.1:4100';
const METRO = 'http://localhost:8081/status';
const APP = 'com.nneme.eaglesdrills';

const run = (folder, args, env = {}) =>
  spawn(process.execPath, args, {
    cwd: join(root, folder),
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, ...env },
  });

const answers = (url) =>
  fetch(url).then(
    (response) => response.ok,
    () => false,
  );
async function waitFor(check) {
  while (!(await check())) await wait(1000);
}

// Con --clean, los datos son siempre los iniciales y no se guardan al parar
run('.', ['functions/scripts/demo.mjs', '--clean']);
// En 127.0.0.1 (y no solo en ::1) para que el móvil simulado la vea en 10.0.2.2: de ahí carga el campo
run('web', ['node_modules/@angular/cli/bin/ng.js', 'serve', '--host', '127.0.0.1']);

const sdk = process.env.ANDROID_HOME;
// Los avisos de adb mientras arranca el móvil («device offline») no interesan: solo se lee la respuesta
const adb = (...args) =>
  execFileSync(join(sdk, 'platform-tools', 'adb'), args, {
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();

async function startPhone() {
  const emulator = join(sdk, 'emulator', 'emulator');
  const phone = execFileSync(emulator, ['-list-avds'], { encoding: 'utf-8' }).trim().split(/\r?\n/).pop();
  // -no-snapshot: siempre arranca de cero. Si la última vez se cerró mal, lo guardado puede dejarlo colgado
  spawn(emulator, ['-avd', phone, '-no-snapshot'], { stdio: 'ignore', detached: true }).unref();
  // --no-dev: la app se ve como la final, sin la barra de desarrollo
  run('mobile', ['node_modules/expo/bin/cli', 'start', '--no-dev', '--port', '8081'], {
    EXPO_PUBLIC_FIRESTORE_HOST: '10.0.2.2',
    CI: '1',
  });

  await waitFor(() => {
    try {
      return adb('shell', 'getprop', 'sys.boot_completed') === '1';
    } catch {
      return false; // todavía está arrancando
    }
  });
  // Al arrancar, el móvil simulado a veces no recibe avisos hasta que se vuelve a conectar a la red
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable');
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable');

  await waitFor(() => answers(METRO));
  if (!adb('shell', 'pm', 'list', 'packages', APP)) {
    console.log('\nThe app is not installed. Build it once with "npx expo run:android" (see mobile/README.md).');
    return;
  }
  adb('shell', 'am', 'start', '-n', `${APP}/.MainActivity`);
}

process.on('SIGINT', () => {
  if (sdk) {
    try {
      adb('emu', 'kill');
    } catch {
      // ya estaba cerrado
    }
  }
});

if (sdk) startPhone();
else console.log('ANDROID_HOME is not set: only the web will start.');

// La web solo usa los emuladores si los encuentra al abrirse: primero ellos y después la web
await waitFor(() => answers(EMULATORS));
await waitFor(() => answers(WEB));
const { email, password } = JSON.parse(readFileSync(join(root, 'functions/seed/coach.json'), 'utf-8'));
console.log(`\nCoach web ready: ${WEB}/login\n  Email:    ${email}\n  Password: ${password}  (test account, only in the emulator)\n`);
