// Tarjeta de un entrenamiento o de un partido: cuándo, qué, dónde y la respuesta de la jugadora.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { TeamEvent } from '../events';
import { Answer } from '../models/callUp';
import AnswerTag from './AnswerTag';
import { feedback } from './feedback';
import { fonts, makeStyles, sizes, useColors } from '../theme';

type Props = {
  event: TeamEvent;
  /** undefined = la jugadora no está convocada: no se enseña ninguna respuesta. */
  answer?: Answer | null;
  onPress: () => void;
};

export default function EventCard({ event, answer, onPress }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const isMatch = event.kind === 'matches';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={(s) => [styles.card, isMatch && styles.match, feedback(s)]}>
      <View style={styles.cardText}>
        <View style={styles.dateRow}>
          {isMatch ? <Ionicons name="trophy" size={14} color={colors.accent} /> : null}
          <Text style={styles.date}>
            {event.dayText} · {event.timeText}
          </Text>
        </View>
        <Text style={styles.title}>{event.title}</Text>
        <Text style={styles.place}>{event.place}</Text>
        {answer !== undefined ? <AnswerTag answer={answer} /> : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
  },
  // Los partidos se distinguen por el trofeo y el borde lima
  match: { borderColor: colors.accent, backgroundColor: colors.limeSoft },
  cardText: { flex: 1, gap: 4 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  date: { flex: 1, fontFamily: fonts.bold, fontSize: sizes.small, color: colors.accent },
  title: { fontFamily: fonts.bold, fontSize: 17, color: colors.text },
  place: { fontFamily: fonts.text, fontSize: sizes.small, color: colors.muted, marginBottom: 4 },
}));
