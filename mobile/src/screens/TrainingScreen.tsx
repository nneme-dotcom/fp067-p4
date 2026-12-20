// Un entrenamiento: fecha, lugar, notas, los botones para decir si voy o no y, al aceptar, sus drills en orden.
// Es la pantalla que se abre al tocar un aviso.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { Drill } from '../models/drill';
import { Answer } from '../models/callUp';
import { Training } from '../models/training';
import { getDrill } from '../services/drills';
import { playsThatWeek } from '../services/matches';
import { getAnswer } from '../services/responses';
import { getTraining } from '../services/trainings';
import { usePlayer } from '../PlayerContext';
import { formatDay, formatTime } from '../dates';
import { toDay } from '../days';
import AnswerBar from '../components/AnswerBar';
import DrillCard from '../components/DrillCard';
import Fact from '../components/Fact';
import Message from '../components/Message';
import { fonts, makeStyles, MAX_WIDTH, sizes, useColors } from '../theme';

// Un drill del entrenamiento, con sus minutos.
type Item = { drill: Drill; minutes: number };

type Props = NativeStackScreenProps<RootStackParamList, 'Training'>;

export default function TrainingScreen({ route, navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { id, openedAt } = route.params;
  const { player, noticeCount } = usePlayer();
  const playerId = player?.id;

  const [training, setTraining] = useState<Training | null>(null);
  const [drills, setDrills] = useState<Item[]>([]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  // true si ha aceptado un partido de esa semana: también puede ver los drills.
  const [plays, setPlays] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  // Número de la última lectura. Si empieza otra, el resultado de la anterior se descarta.
  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    const thisLoad = ++lastLoad.current;
    try {
      const found = await getTraining(id);
      const list = await Promise.all((found?.drillIds ?? []).map((drillId) => getDrill(drillId)));
      const saved = found && playerId ? await getAnswer('trainings', id, playerId) : null;
      const match = found && playerId ? await playsThatWeek(toDay(found.date.toDate()), playerId) : false;
      if (thisLoad !== lastLoad.current) return;

      setTraining(found);
      // getDrill devuelve null si el drill está retirado o ya no existe: esos no se enseñan.
      setDrills(list.flatMap((drill, i) => (drill ? [{ drill, minutes: found?.drillMinutes[i] ?? 0 }] : [])));
      setAnswer(saved);
      setPlays(match);
      setError(false);
    } catch {
      if (thisLoad !== lastLoad.current) return;
      setError(true);
    }
    setLoading(false);
  }, [id, playerId]);

  // Al abrir la pantalla, también desde un aviso (openedAt cambia), se enseña la rueda de carga.
  useEffect(() => {
    setLoading(true);
  }, [load, openedAt]);

  // Se lee al abrirla y también si llega un aviso mientras está abierta: en ese caso, sin rueda de carga.
  useEffect(() => {
    load();
  }, [load, openedAt, noticeCount]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function retry() {
    setLoading(true);
    load();
  }

  function answered(next: Answer) {
    setAnswer(next);
    // Se vuelve a leer: una lectura empezada antes de guardar traería la respuesta anterior.
    load();
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }
  // Si ya hay algo en pantalla, un fallo al volver a leer no lo quita.
  if (error && !training) {
    return (
      <View style={styles.center}>
        <Message icon="cloud-offline-outline" text="Could not load this training. Check your connection." action="Retry" onPress={retry} />
      </View>
    );
  }
  if (!training) {
    return (
      <View style={styles.center}>
        <Message icon="calendar-outline" text="This training no longer exists." action="My call-ups" onPress={() => navigation.popToTop()} />
      </View>
    );
  }

  // Los drills se ven al aceptar el entrenamiento o un partido de esa semana.
  const called = playerId !== undefined && training.calledIds.includes(playerId);
  const unlocked = (called && answer === 'going') || plays;
  const total = drills.reduce((sum, { minutes }) => sum + minutes, 0);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        <Text style={styles.title} accessibilityRole="header">
          {training.title}
        </Text>

        <View style={styles.facts}>
          <Fact icon="calendar-outline" text={formatDay(training.date)} />
          <Fact icon="time-outline" text={formatTime(training.date)} />
          <Fact icon="location-outline" text={training.place} />
        </View>

        {training.notes ? (
          <View style={styles.notes}>
            <Text style={styles.notesLabel}>Coach's notes</Text>
            <Text style={styles.text}>{training.notes}</Text>
          </View>
        ) : null}

        <Text style={styles.sectionTitle} accessibilityRole="header">
          Drills
        </Text>
        {drills.length === 0 ? (
          <Text style={styles.muted}>The coach has not added any drills yet.</Text>
        ) : (
          <Text style={styles.muted}>
            {drills.length} {drills.length === 1 ? 'drill' : 'drills'} · {total} min
          </Text>
        )}
        {drills.length > 0 && !unlocked ? (
          <View style={styles.notes}>
            <Fact
              icon="lock-closed-outline"
              text={called ? "Answer “I'm going” to see the drills." : 'Only the players who are going can see the drills.'}
            />
          </View>
        ) : null}
        {/* El mismo drill puede salir dos veces en un entrenamiento, por eso la posición va en la key */}
        {unlocked
          ? drills.map(({ drill, minutes }, i) => (
              <DrillCard key={`${i}-${drill.id}`} drill={drill} minutes={minutes} onPress={() => navigation.navigate('Detail', { id: drill.id })} />
            ))
          : null}
      </ScrollView>

      <AnswerBar kind="trainings" id={id} calledIds={training.calledIds} answer={answer} onSaved={answered} />
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  content: { padding: 16, gap: 14, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  title: { fontFamily: fonts.title, fontSize: sizes.title, lineHeight: sizes.title + 2, letterSpacing: 1, color: colors.accent },
  facts: { gap: 8 },
  notes: { gap: 6, padding: 14, backgroundColor: colors.limeSoft, borderRadius: 10 },
  notesLabel: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.accent },
  text: { fontFamily: fonts.text, fontSize: sizes.body, lineHeight: 24, color: colors.text },
  muted: { fontFamily: fonts.text, fontSize: sizes.body, color: colors.muted },
  sectionTitle: { fontFamily: fonts.title, fontSize: sizes.section, letterSpacing: 1, color: colors.text, marginTop: 8 },
}));
