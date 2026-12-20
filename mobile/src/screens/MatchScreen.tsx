// Un partido: cuándo es, dónde y los botones para decir si voy o no. Es la pantalla que se abre al tocar su aviso.
// Al aceptar salen los entrenamientos de esa semana, para ver los drills con los que se prepara.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { Answer } from '../models/callUp';
import { Match } from '../models/match';
import { getMatch } from '../services/matches';
import { getAnswer } from '../services/responses';
import { getTrainings } from '../services/trainings';
import { usePlayer } from '../PlayerContext';
import { mondayOf } from '../days';
import { matchEvent, TeamEvent, trainingEvent } from '../events';
import AnswerBar from '../components/AnswerBar';
import EventCard from '../components/EventCard';
import Fact from '../components/Fact';
import Message from '../components/Message';
import { fonts, makeStyles, MAX_WIDTH, sizes, useColors } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Match'>;

export default function MatchScreen({ route, navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { id, openedAt } = route.params;
  const { player, noticeCount } = usePlayer();
  const playerId = player?.id;

  const [match, setMatch] = useState<Match | null>(null);
  // Los entrenamientos de la semana del partido.
  const [trainings, setTrainings] = useState<TeamEvent[]>([]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  // Número de la última lectura. Si empieza otra, el resultado de la anterior se descarta.
  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    const thisLoad = ++lastLoad.current;
    try {
      const found = await getMatch(id);
      const saved = found && playerId ? await getAnswer('matches', id, playerId) : null;
      const all = found ? (await getTrainings()).map(trainingEvent) : [];
      if (thisLoad !== lastLoad.current) return;

      setMatch(found);
      setAnswer(saved);
      setTrainings(all.filter(({ day }) => found && mondayOf(day) === mondayOf(found.date)));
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
  if (error && !match) {
    return (
      <View style={styles.center}>
        <Message icon="cloud-offline-outline" text="Could not load this match. Check your connection." action="Retry" onPress={retry} />
      </View>
    );
  }
  if (!match) {
    return (
      <View style={styles.center}>
        <Message icon="trophy-outline" text="This match is no longer in the calendar." action="My call-ups" onPress={() => navigation.popToTop()} />
      </View>
    );
  }

  const { title, dayText, timeText, place } = matchEvent(match);
  const called = playerId !== undefined && match.calledIds.includes(playerId);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>

        <View style={styles.facts}>
          <Fact icon="calendar-outline" text={dayText} />
          <Fact icon="time-outline" text={timeText} />
          <Fact icon={match.home ? 'home-outline' : 'bus-outline'} text={match.home ? 'Home' : 'Away'} />
          {match.place ? <Fact icon="location-outline" text={place} /> : null}
        </View>

        {called && trainings.length > 0 ? (
          <>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Trainings that week
            </Text>
            {answer === 'going' ? (
              trainings.map((event) => (
                <EventCard key={event.id} event={event} onPress={() => navigation.navigate('Training', { id: event.id })} />
              ))
            ) : (
              <View style={styles.locked}>
                <Fact icon="lock-closed-outline" text="Answer “I'm going” to see the drills you will do to prepare this match." />
              </View>
            )}
          </>
        ) : null}
      </ScrollView>

      <AnswerBar kind="matches" id={id} calledIds={match.calledIds} answer={answer} onSaved={answered} />
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  content: { padding: 16, gap: 14, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  title: { fontFamily: fonts.title, fontSize: sizes.title, lineHeight: sizes.title + 2, letterSpacing: 1, color: colors.accent },
  facts: { gap: 8 },
  locked: { padding: 14, backgroundColor: colors.limeSoft, borderRadius: 10 },
  sectionTitle: { fontFamily: fonts.title, fontSize: sizes.section, letterSpacing: 1, color: colors.text, marginTop: 8 },
}));
