// Tarjeta de un drill. Sale en la biblioteca y dentro de cada entrenamiento.
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Drill } from '../models/drill';
import { feedback } from './feedback';
import { fonts, groupColors, makeStyles, sizes, useColors } from '../theme';

// Franja del color de su tipo, miniatura con el número de jugadores
// (como un dorsal), nombre, objetivo y etiquetas de pista y fundamento.
export default function DrillCard({ drill, onPress }: { drill: Drill; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const stripe = drill.group ? groupColors[drill.group] : colors.border;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${drill.name}. ${drill.players} players, ${drill.space}.`}
      style={(state) => [styles.card, { borderLeftColor: stripe }, feedback(state)]}
    >
      <View style={styles.thumbWrap}>
        {drill.image ? <Image source={{ uri: drill.image }} style={styles.thumb} resizeMode="cover" /> : <View style={styles.thumb} />}
        <View style={styles.players}>
          <Text style={styles.playersNumber}>{drill.players}</Text>
          <Ionicons name="people" size={11} color={colors.lime} />
        </View>
      </View>
      <View style={styles.cardText}>
        <Text style={styles.name} numberOfLines={1}>
          {drill.name}
        </Text>
        <Text style={styles.objective} numberOfLines={2}>
          {drill.objective}
        </Text>
        <Text style={styles.cardTag} numberOfLines={1}>
          {drill.space}
          {drill.focus ? ` · ${drill.focus}` : ''}
        </Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.border,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderRadius: 10,
  },
  thumbWrap: { width: 112, alignSelf: 'flex-start' },
  thumb: { width: '100%', aspectRatio: 16 / 9, borderRadius: 6, backgroundColor: colors.border },
  // El número de jugadores sobre la miniatura, como un dorsal
  players: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderRadius: 4,
    paddingHorizontal: 5,
  },
  playersNumber: { fontFamily: fonts.title, fontSize: 20, lineHeight: 22, color: colors.lime },
  cardText: { flex: 1, gap: 4 },
  name: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  objective: { fontFamily: fonts.text, fontSize: sizes.small, lineHeight: 20, color: colors.text },
  cardTag: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.muted, marginTop: 2 },
}));
