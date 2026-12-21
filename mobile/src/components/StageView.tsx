// El campo del simulador del stage con los drills del entrenamiento: el mismo que ve el entrenador en la web.
// Es una página web (public/stage de la web) dentro de la app. Con ‹ › se cambia de drill y la animación cambia.
import { createElement } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { makeStyles } from '../theme';

// Con los emuladores, la página la sirve la web del entrenador en el PC; si no, la web publicada.
const HOST = process.env.EXPO_PUBLIC_FIRESTORE_HOST;
const PAGE = HOST ? `http://${HOST}:4200/stage/index.html` : 'https://vbe-eagles-p4.web.app/stage/index.html';

type Props = {
  drills: { id: string; minutes: number }[];
  /** La hora de inicio (HH:mm), para que cada drill diga a qué hora empieza. */
  start: string;
};

export default function StageView({ drills, start }: Props) {
  const styles = useStyles();
  const list = drills.map(({ id, minutes }) => `${encodeURIComponent(id)}:${minutes}`).join(',');
  const uri = `${PAGE}?drills=${list}&start=${encodeURIComponent(start)}`;

  return (
    <View style={styles.box} accessibilityLabel="Drills of the training on the court">
      {Platform.OS === 'web' ? (
        // En el navegador (Snack, vista web) no hay WebView: un iframe hace lo mismo
        createElement('iframe', { src: uri, title: 'Drills on the court', style: { border: 0, width: '100%', height: '100%' } })
      ) : (
        <WebView source={{ uri }} style={styles.web} originWhitelist={['*']} mediaPlaybackRequiresUserAction={false} />
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  box: { height: 560, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: '#e9eef3' },
  web: { flex: 1, backgroundColor: '#e9eef3' },
}));
