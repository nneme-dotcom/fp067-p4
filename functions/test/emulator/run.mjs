// Arranca los emuladores de Firestore y Functions, pasa las pruebas de esta carpeta y los cierra.
// El proyecto empieza por "demo-": así el emulador nunca puede escribir datos reales.
// Hace falta internet: una prueba copia los drills reales, que solo se leen.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = mkdtempSync(join(tmpdir(), 'p4-push-'));
const fakeFcm = new URL('./fake-fcm.mjs', import.meta.url).href;

const result = spawnSync(
  process.execPath,
  [
    fileURLToPath(new URL('../../node_modules/firebase-tools/lib/bin/firebase.js', import.meta.url)),
    'emulators:exec',
    '--only=functions,firestore',
    '--config=firebase.emulators.json',
    '--project=demo-fp067-p4',
    'node --test functions/test/emulator/*.test.mjs',
  ],
  {
    stdio: 'inherit',
    cwd: fileURLToPath(new URL('../../../', import.meta.url)), // la raíz, donde está la configuración
    env: {
      ...process.env,
      SENT_FILE: join(folder, 'sent.jsonl'), // aquí se apuntan los avisos "enviados"
      NODE_OPTIONS: `--import=${fakeFcm}`, // cambia FCM antes de que carguen las funciones
    },
  },
);

rmSync(folder, { recursive: true, force: true });
process.exit(result.status ?? 1);
