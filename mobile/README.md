# FP067 · Producto 4 · App móvil de las jugadoras

App en **React Native (Expo)** para las jugadoras de VBE Eagles Echternach. Cada jugadora ve los entrenamientos y los partidos a los que está convocada, recibe un **aviso push** cuando el entrenador crea o cambia uno y responde si va o no. Al aceptar, ve los drills del entrenamiento en un solo campo, el mismo que ve el entrenador en la web.

## Pantallas
- **My call-ups** (inicio): los entrenamientos y los partidos de la jugadora, separados en próximos y pasados, con su respuesta. Desde aquí se abre el calendario, se cambia de jugadora y se elige el tema claro u oscuro.
- **Who are you?**: lista de jugadoras. Sale la primera vez que se abre la app y la elección se guarda en el móvil (AsyncStorage). No hay login.
- **Training**: fecha, hora, lugar, notas y los botones **I'm going** / **I can't go**. El que está en lima es la respuesta actual, y se puede cambiar. Los drills se ven al aceptar el entrenamiento o un partido de esa semana: un campo 3D en un WebView (`src/components/StageView.tsx`), con ‹ › para pasar de drill. La página es `web/public/stage/`: con los emuladores la sirve la web del PC (`10.0.2.2:4200`); si no, la web publicada.
- **Match**: fecha, hora, si es en casa o fuera y los mismos botones. Al aceptar salen los entrenamientos de esa semana.
- **Calendar**: los entrenamientos y los partidos, por semanas o por meses. Al tocar un día se ve solo lo de ese día. Todo lo cambia el entrenador en la web.

## Avisos push
El código está en [`App.tsx`](App.tsx). Los avisos los mandan las Cloud Functions; la app se registra y los trata:

| Momento | Qué pasa | Función |
|---|---|---|
| Al elegir jugadora | Pide permiso, obtiene el token y lo guarda en `devices/{token}` con `role: 'player'` y su `playerId` | `getToken` |
| Firebase renueva el token | Se guarda el nuevo | `onTokenRefresh` |
| App abierta | Android no enseña nada: la app pinta un cartel arriba; al tocarlo se abre el entrenamiento o el partido | `onMessage` |
| App en segundo plano | Android enseña la notificación; al tocarla se abre el entrenamiento o el partido | `onNotificationOpenedApp` |
| App cerrada | Igual, y la app arranca directamente en esa pantalla | `getInitialNotification` |

Android exige tres cosas más, que se configuran en `app.json`:
- El permiso `POST_NOTIFICATIONS` (desde Android 13 hay que pedirlo también en la app).
- Un **canal** de notificaciones, `trainings`. Firebase no lo crea, así que lo hace el plugin propio [`plugins/withAndroidSetup.js`](plugins/withAndroidSetup.js), que además añade el icono y el color del aviso.
- `firebase.json`, que pone `trainings` como canal por defecto si un mensaje llega sin canal.

Que los drills no se vean hasta aceptar es una decisión de la pantalla, no una regla de seguridad: las jugadoras no tienen cuenta, así que Firestore no puede saber quién los pide.

## Dos librerías de Firebase
- **Datos:** el SDK de JavaScript (Firestore Lite), igual que en el Producto 3.
- **Push:** `@react-native-firebase/app` y `/messaging`, porque recibir avisos con la app cerrada necesita código nativo. Usa el Firebase real: el token y los avisos no se emulan. Por eso la app ya no funciona en Expo Go ni en CodeSandbox: hay que compilarla.

## Tema claro y oscuro
Los colores de los dos temas están en [`src/theme.ts`](src/theme.ts). Cada pantalla crea sus estilos con `makeStyles`, que recibe los colores del tema. Al principio la app usa el tema del móvil; si se toca el botón del sol o la luna, la elección se guarda en el dispositivo.

## Datos reales o emulador
La app usa el Firebase real. Para hacer pruebas con el emulador de Firestore se pone la dirección del ordenador en la variable de entorno `EXPO_PUBLIC_FIRESTORE_HOST`:

| Dónde se prueba | Valor |
|---|---|
| Emulador de Android | `10.0.2.2` |
| Teléfono por USB, con `adb reverse tcp:8180 tcp:8180` | `127.0.0.1` |
| Versión web | `127.0.0.1` |

El emulador usa HTTP sin cifrar. Android solo lo permite en la compilación de desarrollo (`debug`), que es la que se usa; en la `release` sigue bloqueado.

## Versiones
Expo 58 · React Native 0.88 · React Native Firebase 27.2.0, cuya documentación indica que está probada con Expo 58.0.0 y React Native 0.88. Pide Kotlin 2.4.0 o superior, y por eso se fija con `expo-build-properties`.

## Cómo compilarla (Windows)
Hace falta:
- **JDK 17** (la versión que usa el plugin de Gradle de React Native).
- Android Studio con el SDK: plataforma 37, Build-Tools 37.0.0, NDK 27.1.12297006 y CMake.
- Un emulador **con Google Play**: sin él no llegan los avisos.
- El fichero `google-services.json` de la app Android `com.nneme.eaglesdrills`, descargado de la consola de Firebase y guardado en esta carpeta.

Con el emulador de Android abierto (y, para hacer pruebas, los de Firebase en marcha y `EXPO_PUBLIC_FIRESTORE_HOST` con su valor):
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
