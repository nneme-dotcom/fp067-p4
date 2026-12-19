// Plugin de configuración de Expo: se ejecuta con `npx expo prebuild` y completa el proyecto de Android.
// Hace dos cosas que @react-native-firebase/messaging deja en manos de la app:
//   1. Crear el canal de notificaciones `trainings` al arrancar la app.
//   2. Añadir el icono y el color del aviso a los recursos de Android.
const fs = require('fs');
const path = require('path');
const { withAndroidColors, withDangerousMod, withMainApplication } = require('expo/config-plugins');

// Las Cloud Functions mandan los avisos a este mismo canal (channelId: 'trainings').
// IMPORTANCE_HIGH: el aviso suena y aparece arriba aunque se esté usando otra app.
// Los canales existen desde Android 8 (versión O), por eso la comprobación.
const CHANNEL_CODE = `
    // Canal de los avisos de entrenamientos (lo añade plugins/withTrainingsChannel.js)
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
      val channel = android.app.NotificationChannel("trainings", "Trainings", android.app.NotificationManager.IMPORTANCE_HIGH)
      channel.description = "New trainings and changes"
      getSystemService(android.app.NotificationManager::class.java).createNotificationChannel(channel)
    }`;

// 1. Escribe el código del canal en MainApplication.kt, justo después de super.onCreate().
function withChannel(config) {
  return withMainApplication(config, (mod) => {
    const code = mod.modResults.contents;
    if (code.includes('NotificationChannel("trainings"')) return mod;
    if (!code.includes('super.onCreate()')) {
      throw new Error('withTrainingsChannel: super.onCreate() not found in MainApplication.kt');
    }
    mod.modResults.contents = code.replace('super.onCreate()', `super.onCreate()${CHANNEL_CODE}`);
    return mod;
  });
}

// 2a. Copia el icono a res/drawable.
function withIcon(config) {
  return withDangerousMod(config, [
    'android',
    (mod) => {
      const { projectRoot, platformProjectRoot } = mod.modRequest;
      const drawable = path.join(platformProjectRoot, 'app/src/main/res/drawable');
      fs.mkdirSync(drawable, { recursive: true });
      fs.copyFileSync(path.join(projectRoot, 'assets/notification_icon.xml'), path.join(drawable, 'notification_icon.xml'));
      return mod;
    },
  ]);
}

// 2b. Añade el color lima de la app a colors.xml.
function withColor(config) {
  return withAndroidColors(config, (mod) => {
    const colors = (mod.modResults.resources.color ??= []);
    if (!colors.some((color) => color.$.name === 'notification_icon_color')) {
      colors.push({ $: { name: 'notification_icon_color' }, _: '#cddc39' });
    }
    return mod;
  });
}

module.exports = (config) => withColor(withIcon(withChannel(config)));
