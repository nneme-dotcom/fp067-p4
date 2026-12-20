// Aviso que llega con la app abierta. Android no enseña la notificación en ese caso,
// así que la app pinta este cartel arriba: al tocarlo se abre el entrenamiento o el partido.
// Si el aviso no trae ninguno (una prueba desde la consola de Firebase), al tocarlo solo se cierra.
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import FadeIn from './FadeIn';
import { feedback } from './feedback';
import { fonts, makeStyles, MAX_WIDTH, sizes, useColors } from '../theme';

/** Lo que abre un aviso: la pantalla y el id del documento. */
export type NoticeTarget = { screen: 'Training' | 'Match'; id: string };

export type Notice = { title: string; body: string; target?: NoticeTarget };

// Tiempo que se queda en pantalla si no se toca.
const VISIBLE_MS = 8000;

type Props = { notice: Notice; onOpen: () => void; onClose: () => void };

export default function NoticeBanner({ notice, onOpen, onClose }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const timer = setTimeout(onClose, VISIBLE_MS);
    return () => clearTimeout(timer);
    // Solo cuando llega otro aviso: así el tiempo no vuelve a empezar cada vez que se repinta la app.
  }, [notice]);

  return (
    <FadeIn style={[styles.wrap, { top: insets.top + 8 }]}>
      <View style={styles.card} accessibilityLiveRegion="polite">
        <Pressable onPress={onOpen} accessibilityRole="button" style={(s) => [styles.main, feedback(s)]}>
          <Ionicons name="notifications" size={22} color={colors.accent} />
          <View style={styles.texts}>
            <Text style={styles.title}>{notice.title}</Text>
            <Text style={styles.body} numberOfLines={3}>
              {notice.body}
            </Text>
          </View>
        </Pressable>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close notification" style={(s) => feedback(s)}>
          <Ionicons name="close" size={20} color={colors.muted} />
        </Pressable>
      </View>
    </FadeIn>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    maxWidth: MAX_WIDTH,
    padding: 14,
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: 10,
    elevation: 8,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.bold, fontSize: sizes.body, color: colors.text },
  body: { fontFamily: fonts.text, fontSize: sizes.small, lineHeight: 20, color: colors.text },
}));
