// Tarjetas grises que ocupan el sitio de la lista mientras carga (en vez de un círculo girando).
// Parpadean despacio para que se note que la app está trabajando.
import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { makeStyles } from '../theme';

export default function Skeleton({ cards = 5 }: { cards?: number }) {
  const styles = useStyles();
  const pulse = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View style={{ opacity: pulse, gap: 12 }} accessibilityLabel="Loading">
      {Array.from({ length: cards }, (_, i) => (
        <View key={i} style={styles.card}>
          <View style={styles.thumb} />
          <View style={styles.lines}>
            <View style={[styles.line, { width: '60%', height: 16 }]} />
            <View style={[styles.line, { width: '90%' }]} />
            <View style={[styles.line, { width: '40%' }]} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 10, backgroundColor: colors.surfaceAlt },
  thumb: { width: 104, aspectRatio: 16 / 9, borderRadius: 6, backgroundColor: colors.border },
  lines: { flex: 1, gap: 8, justifyContent: 'center' },
  line: { height: 12, borderRadius: 4, backgroundColor: colors.border },
}));
