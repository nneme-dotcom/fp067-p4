// Calendario de competición: los partidos por mes. Solo es para consultarlo.
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Match } from '../models/match';
import { getMatches } from '../services/matches';
import { usePlayer } from '../PlayerContext';
import { matchDate } from '../dates';
import CourtLines from '../components/CourtLines';
import Message from '../components/Message';
import Skeleton from '../components/Skeleton';
import { fonts, makeStyles, MAX_WIDTH, sizes, useColors } from '../theme';

export default function CalendarScreen() {
  const styles = useStyles();
  const colors = useColors();
  const { noticeCount } = usePlayer();
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const insets = useSafeAreaInsets();

  const load = useCallback(async () => {
    try {
      setMatches(await getMatches());
      setError(false);
    } catch {
      setError(true);
    }
    setLoading(false);
  }, []);

  // Se lee al abrir la pantalla y al volver a la app.
  useEffect(() => {
    load();
  }, [load, noticeCount]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function retry() {
    setLoading(true);
    load();
  }

  // Un apartado por mes. Los partidos ya vienen ordenados por fecha.
  const sections: { title: string; data: Match[] }[] = [];
  for (const match of matches) {
    const title = matchDate(match, { month: 'long', year: 'numeric' });
    if (sections.at(-1)?.title !== title) sections.push({ title, data: [] });
    sections.at(-1)?.data.push(match);
  }

  return (
    <SectionList
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: 16 + insets.bottom }]}
      sections={sections}
      keyExtractor={(match) => match.id}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
      ListHeaderComponent={
        <View style={styles.hero}>
          <CourtLines />
          <Text style={styles.title} accessibilityRole="header">
            Match calendar
          </Text>
        </View>
      }
      renderSectionHeader={({ section }) => (
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {section.title}
        </Text>
      )}
      renderItem={({ item }) => <MatchCard match={item} />}
      ListEmptyComponent={
        loading ? (
          <Skeleton cards={4} />
        ) : error ? (
          <Message icon="cloud-offline-outline" text="Could not load the calendar. Check your connection." action="Retry" onPress={retry} />
        ) : (
          <Message icon="trophy-outline" text="There are no matches yet." />
        )
      }
    />
  );
}

// Tarjeta de un partido: el día en grande, el rival, la hora si se sabe y si es en casa o fuera.
function MatchCard({ match }: { match: Match }) {
  const styles = useStyles();
  const time = match.time ? matchDate(match, { hour: 'numeric', minute: '2-digit' }) : 'Time to be confirmed';
  return (
    <View style={styles.card} accessible>
      <View style={styles.day}>
        <Text style={styles.dayNumber}>{matchDate(match, { day: 'numeric' })}</Text>
        <Text style={styles.dayName}>{matchDate(match, { weekday: 'short' })}</Text>
      </View>
      <View style={styles.cardText}>
        <Text style={styles.opponent}>
          {match.home ? 'vs' : 'at'} {match.opponent}
        </Text>
        <Text style={styles.muted}>{match.place ? `${time} · ${match.place}` : time}</Text>
      </View>
      <Text style={[styles.side, match.home && styles.sideHome]}>{match.home ? 'Home' : 'Away'}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingTop: 0, gap: 12, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  hero: { marginHorizontal: -16, paddingHorizontal: 16, paddingVertical: 20, overflow: 'hidden' },
  title: { fontFamily: fonts.title, fontSize: sizes.hero, lineHeight: sizes.hero, letterSpacing: 1, color: colors.text },
  sectionTitle: { fontFamily: fonts.title, fontSize: sizes.section, letterSpacing: 1, color: colors.text, marginTop: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
  },
  day: { width: 44, alignItems: 'center' },
  dayNumber: { fontFamily: fonts.title, fontSize: 34, lineHeight: 36, color: colors.accent },
  dayName: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.muted },
  cardText: { flex: 1, gap: 4 },
  opponent: { fontFamily: fonts.bold, fontSize: 17, color: colors.text },
  muted: { fontFamily: fonts.text, fontSize: sizes.small, color: colors.muted },
  // En casa, en lima; fuera, solo con el borde.
  side: {
    fontFamily: fonts.bold,
    fontSize: sizes.small,
    color: colors.text,
    borderColor: colors.muted,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  sideHome: { backgroundColor: colors.lime, borderColor: colors.lime, color: colors.onLime },
}));
