# FP067 · Producto 4 · App móvil de las jugadoras

App en **React Native (Expo)** para las jugadoras de VBE Eagles Echternach. Cada jugadora ve los entrenamientos a los que está convocada, recibe un **aviso push** cuando el entrenador crea o cambia uno y responde si va o no. Conserva la biblioteca de drills, el detalle y el vídeo del Producto 3.

## Pantallas
- **My trainings** (inicio): los entrenamientos de la jugadora, separados en próximos y pasados, con su respuesta. Desde aquí se abre la biblioteca de drills y se cambia de jugadora.
- **Who are you?**: lista de jugadoras. Sale la primera vez que se abre la app y la elección se guarda en el móvil (AsyncStorage). No hay login.
- **Training**: fecha, hora, lugar, notas, drills en orden y los botones **I'm going** / **I can't go**. El que está en lima es la respuesta actual, y se puede cambiar.
- **Drills**, **Drill** y **Video**: la biblioteca del Producto 3, solo lectura.

## Avisos push
El código está en [`App.tsx`](App.tsx). Los avisos los mandan las Cloud Functions; la app se registra y los trata:

| Momento | Qué pasa | Función |
|---|---|---|
| Al elegir jugadora | Pide permiso, obtiene el token y lo guarda en `devices/{token}` con `role: 'player'` y su `playerId` | `getToken` |
| Firebase renueva el token | Se guarda el nuevo | `onTokenRefresh` |
| App abierta | Android no enseña nada: la app pinta un cartel arriba; al tocarlo se abre el entrenamiento | `onMessage` |
| App en segundo plano | Android enseña la notificación; al tocarla se abre el entrenamiento | `onNotificationOpenedApp` |
| App cerrada | Igual, y la app arranca directamente en ese entrenamiento | `getInitialNotification` |

Android exige tres cosas más, que se configuran en `app.json`:
- El permiso `POST_NOTIFICATIONS` (desde Android 13 hay que pedirlo también en la app).
- Un **canal** de notificaciones, `trainings`. Firebase no lo crea, así que lo hace el plugin propio [`plugins/withAndroidSetup.js`](plugins/withAndroidSetup.js), que además añade el icono y el color del aviso.
- `firebase.json`, que pone `trainings` como canal por defecto si un mensaje llega sin canal.

## Dos librerías de Firebase
- **Datos:** el SDK de JavaScript (Firestore Lite), igual que en el Producto 3, conectado al **emulador de Firestore** que se ejecuta en el ordenador con las Cloud Functions (puerto 8180).
- **Push:** `@react-native-firebase/app` y `/messaging`, porque recibir avisos con la app cerrada necesita código nativo. Usa el Firebase real: el token y los avisos no se emulan. Por eso la app ya no funciona en Expo Go ni en CodeSandbox: hay que compilarla.

## Dónde está el emulador de Firestore
La dirección del ordenador es un único valor, `FIRESTORE_HOST`, en [`src/firebase.ts`](src/firebase.ts):

| Dónde se prueba | Valor |
|---|---|
| Emulador de Android | `10.0.2.2` (por defecto, no hay que hacer nada) |
| Versión web | `127.0.0.1` |

Para cambiarlo sin tocar el código se usa la variable de entorno `EXPO_PUBLIC_FIRESTORE_HOST`.

El emulador usa HTTP sin cifrar. Android solo lo permite en la compilación de desarrollo (`debug`), que es la que se usa; en la `release` sigue bloqueado.

## Versiones
Expo 58 · React Native 0.88 · React Native Firebase 27.2.0, cuya documentación indica que está probada con Expo 58.0.0 y React Native 0.88. Pide Kotlin 2.4.0 o superior, y por eso se fija con `expo-build-properties`.

## Cómo compilarla (Windows)
Hace falta:
- **JDK 17** (la versión que usa el plugin de Gradle de React Native).
- Android Studio con el SDK: plataforma 37, Build-Tools 37.0.0, NDK 27.1.12297006 y CMake.
- Un emulador **con Google Play**: sin él no llegan los avisos.
- El fichero `google-services.json` de la app Android `com.nneme.eaglesdrills`, descargado de la consola de Firebase y guardado en esta carpeta.

Con los emuladores de Firebase ya en marcha (README de la raíz) y el emulador de Android abierto:
```powershell
$env:JAVA_HOME = "<carpeta del JDK 17>"
$env:ANDROID_HOME = "<carpeta del SDK de Android>"
npm install
npx expo prebuild --platform android --clean
npx expo run:android
```
La primera compilación tarda más de 10 minutos. Para generar solo el APK:
```powershell
cd android
.\gradlew.bat app:assembleDebug "-PreactNativeArchitectures=arm64-v8a,x86_64"
```
Queda en `android/app/build/outputs/apk/debug/app-debug.apk`. Es la compilación de desarrollo: no lleva dentro el JavaScript, así que necesita `npx expo start` en el ordenador.

En Windows, la herramienta que compila el C++ falla con rutas de más de 260 caracteres. CMake sabe acortarlas, pero Expo lo desactiva. `plugins/withAndroidSetup.js` lo vuelve a activar: escribe `expo.android.cmakeObjectPathMax=0` en `android/gradle.properties` cada vez que se ejecuta `prebuild`.

La carpeta `android/` la genera `prebuild` y no se sube al repositorio: los cambios se hacen en `app.json` o en `plugins/`.

Otros comandos:
```powershell
npm run typecheck
npm run web
```
La versión web sirve para revisar las pantallas (con `EXPO_PUBLIC_FIRESTORE_HOST` en `127.0.0.1`), pero no recibe avisos.

Iconos: `@expo/vector-icons` (Ionicons, licencia MIT). Fuentes: Bebas Neue e Inter (licencia OFL).
