// Pantalla de inicio: los entrenamientos y los partidos a los que está convocada la jugadora, con su respuesta.
// La primera vez, como todavía no se sabe quién es, enseña la lista de jugadoras para elegir.
import { Linking, Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useEvents } from '../hooks/useEvents';
import { usePlayer } from '../PlayerContext';
import CourtLines from '../components/CourtLines';
import EventCard from '../components/EventCard';
import Message from '../components/Message';
import PlayerList from '../components/PlayerList';
import Skeleton from '../components/Skeleton';
import { feedback } from '../components/feedback';
import { fonts, makeStyles, MAX_WIDTH, sizes, useColors } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Trainings'>;

export default function TrainingsScreen({ navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { player } = usePlayer();
  const { rows, loading, error, refreshing, refresh, retry } = useEvents();
  const insets = useSafeAreaInsets();

  if (!player) return <PlayerList />;

  // Solo mis convocatorias: próximas (la más cercana primero) y pasadas (la más reciente primero).
  const mine = rows.filter((row) => row.answer !== undefined);
  const upcoming = mine.filter((row) => row.event.endsAt >= Date.now());
  const past = mine.filter((row) => row.event.endsAt < Date.now()).reverse();
  const sections = [
    { title: 'Upcoming', data: upcoming },
    { title: 'Past', data: past },
  ].filter((section) => section.data.length > 0);

  return (
    <SectionList
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: 16 + insets.bottom }]}
      sections={loading || error ? [] : sections}
      keyExtractor={(row) => `${row.event.kind}-${row.event.id}`}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.hero}>
            <CourtLines />
            <Text style={styles.title} accessibilityRole="header">
              My call-ups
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
            <LinkButton icon="calendar-outline" text="Calendar" onPress={() => navigation.navigate('Calendar')} />
            <LinkButton icon="book-outline" text="Drill library" onPress={() => navigation.navigate('Drills')} />
          </View>
        </View>
      }
      renderSectionHeader={({ section }) => (
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {section.title}
        </Text>
      )}
      renderItem={({ item: { event, answer } }) => (
        <EventCard
          event={event}
          answer={answer}
          onPress={() => navigation.navigate(event.kind === 'matches' ? 'Match' : 'Training', { id: event.id })}
        />
      )}
      ListEmptyComponent={
        loading ? (
          <Skeleton cards={3} />
        ) : error ? (
          <Message icon="cloud-offline-outline" text="Could not load your call-ups. Check your connection." action="Retry" onPress={retry} />
        ) : (
          <Message icon="calendar-outline" text="You have not been called up yet." />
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
          ? 'Notifications are off, so you will not hear about new call-ups. Turn them on in your phone settings.'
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
}));
