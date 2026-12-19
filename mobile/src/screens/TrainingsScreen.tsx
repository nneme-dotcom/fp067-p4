// Pantalla de inicio: los entrenamientos a los que está convocada la jugadora, con su respuesta.
// La primera vez, como todavía no se sabe quién es, enseña la lista de jugadoras para elegir.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { Answer, Training } from '../models/training';
import { getAnswer, getMyTrainings } from '../services/trainings';
import { usePlayer } from '../PlayerContext';
import { formatDay, formatTime } from '../dates';
import AnswerTag from '../components/AnswerTag';
import CourtLines from '../components/CourtLines';
import Message from '../components/Message';
import PlayerList from '../components/PlayerList';
import Skeleton from '../components/Skeleton';
import { feedback } from '../components/feedback';
import { fonts, makeStyles, MAX_WIDTH, sizes, useColors } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Trainings'>;

// Un entrenamiento sigue en «Upcoming» hasta tres horas después de empezar.
const TRAINING_MS = 3 * 60 * 60 * 1000;

// Un entrenamiento con la respuesta de la jugadora.
type Row = { training: Training; answer: Answer | null };

export default function TrainingsScreen({ navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { player, noticeCount } = usePlayer();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const insets = useSafeAreaInsets();
  const playerId = player?.id;

  // Número de la última lectura. Si empieza otra (por ejemplo, de otra jugadora), la anterior se descarta.
  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    if (!playerId) return;
    const thisLoad = ++lastLoad.current;
    try {
      const trainings = await getMyTrainings(playerId);
      const answers = await Promise.all(trainings.map((t) => getAnswer(t.id, playerId)));
      if (thisLoad !== lastLoad.current) return;
      setRows(trainings.map((training, i) => ({ training, answer: answers[i] })));
      setError(false);
    } catch {
      if (thisLoad !== lastLoad.current) return;
      setError(true);
    }
    setLoading(false);
  }, [playerId]);

  // Al cambiar de jugadora se quitan los entrenamientos de la anterior.
  useEffect(() => {
    setRows([]);
    setLoading(true);
  }, [playerId]);

  // Se lee cada vez que se vuelve a esta pantalla (así se ve la respuesta que se acaba de dar)
  // y cuando llega un aviso con la app abierta.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, noticeCount]),
  );

  function retry() {
    setLoading(true);
    load();
  }

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (!player) return <PlayerList />;

  // Próximos (el más cercano primero) y pasados (el más reciente primero).
  const limit = Date.now() - TRAINING_MS;
  const upcoming = rows.filter((row) => row.training.date.toMillis() >= limit);
  const past = rows.filter((row) => row.training.date.toMillis() < limit).reverse();
  const sections = [
    { title: 'Upcoming', data: upcoming },
    { title: 'Past', data: past },
  ].filter((section) => section.data.length > 0);

  return (
    <SectionList
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: 16 + insets.bottom }]}
      sections={loading || error ? [] : sections}
      keyExtractor={(row) => row.training.id}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.hero}>
            <CourtLines />
            <Text style={styles.title} accessibilityRole="header">
              My trainings
            </Text>
            <View style={styles.playerRow}>
              <Text style={styles.playerName}>
                #{player.number} {player.name}
              </Text>
              <Pressable onPress={() => navigation.navigate('ChoosePlayer')} hitSlop={10} accessibilityRole="button" style={(s) => [styles.change, feedback(s)]}>
                <Text style={styles.link}>Not you? Change</Text>
              </Pressable>
            </View>
          </View>
          <PushNotice />
          <View style={styles.links}>
            <LinkButton icon="trophy-outline" text="Match calendar" onPress={() => navigation.navigate('Calendar')} />
            <LinkButton icon="book-outline" text="Drill library" onPress={() => navigation.navigate('Drills')} />
          </View>
        </View>
      }
      renderSectionHeader={({ section }) => (
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {section.title}
        </Text>
      )}
      renderItem={({ item }) => <TrainingCard row={item} onPress={() => navigation.navigate('Training', { id: item.training.id })} />}
      ListEmptyComponent={
        loading ? (
          <Skeleton cards={3} />
        ) : error ? (
          <Message icon="cloud-offline-outline" text="Could not load your trainings. Check your connection." action="Retry" onPress={retry} />
        ) : (
          <Message icon="calendar-outline" text="You have not been called up for any training yet." />
        )
      }
    />
  );
}

// Acceso a otra parte de la app: el calendario o la biblioteca.
function LinkButton({ icon, text, onPress }: { icon: keyof typeof Ionicons.glyphMap; text: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={(s) => [styles.linkButton, feedback(s)]}>
      <Ionicons name={icon} size={20} color={colors.accent} />
      <Text style={styles.linkButtonText}>{text}</Text>
    </Pressable>
  );
}

// Aviso de que las notificaciones no funcionan, con lo que se puede hacer. Si todo va bien, no se pinta nada.
function PushNotice() {
  const styles = useStyles();
  const { pushStatus, retryPush } = usePlayer();
  if (pushStatus !== 'denied' && pushStatus !== 'error') return null;
  const denied = pushStatus === 'denied';
  return (
    <View style={styles.push}>
      <Text style={styles.pushText}>
        {denied
          ? 'Notifications are off, so you will not hear about new trainings. Turn them on in your phone settings.'
          : 'Could not set up notifications on this phone.'}
      </Text>
      <View style={styles.pushButtons}>
        {denied ? (
          <Pressable onPress={() => Linking.openSettings()} hitSlop={8} accessibilityRole="button" style={(s) => feedback(s)}>
            <Text style={styles.link}>Open settings</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={retryPush} hitSlop={8} accessibilityRole="button" style={(s) => feedback(s)}>
          <Text style={styles.link}>{denied ? 'Check again' : 'Try again'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Tarjeta de un entrenamiento: día y hora, título, lugar y la respuesta de la jugadora.
function TrainingCard({ row, onPress }: { row: Row; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { training, answer } = row;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={(s) => [styles.card, feedback(s)]}>
      <View style={styles.cardText}>
        <Text style={styles.date}>
          {formatDay(training.date)} · {formatTime(training.date)}
        </Text>
        <Text style={styles.cardTitle}>{training.title}</Text>
        <Text style={styles.place}>{training.place}</Text>
        <AnswerTag answer={answer} />
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingTop: 0, gap: 12, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  header: { gap: 12 },
  hero: { marginHorizontal: -16, paddingHorizontal: 16, paddingVertical: 20, gap: 4, overflow: 'hidden' },
  title: { fontFamily: fonts.title, fontSize: sizes.hero, lineHeight: sizes.hero, letterSpacing: 1, color: colors.text },
  playerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  playerName: { fontFamily: fonts.bold, fontSize: sizes.body, color: colors.text },
  change: { paddingVertical: 4, borderRadius: 6 },
  link: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.accent },
  links: { flexDirection: 'row', gap: 12 },
  linkButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 14,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
  },
  linkButtonText: { flex: 1, fontFamily: fonts.bold, fontSize: sizes.body, color: colors.text },
  push: { gap: 10, padding: 14, backgroundColor: colors.limeSoft, borderRadius: 10 },
  pushText: { fontFamily: fonts.text, fontSize: sizes.small, lineHeight: 20, color: colors.text },
  pushButtons: { flexDirection: 'row', gap: 20 },
  sectionTitle: { fontFamily: fonts.title, fontSize: sizes.section, letterSpacing: 1, color: colors.text, marginTop: 8 },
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
  cardText: { flex: 1, gap: 4 },
  date: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.accent },
  cardTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.text },
  place: { fontFamily: fonts.text, fontSize: sizes.small, color: colors.muted, marginBottom: 4 },
}));
