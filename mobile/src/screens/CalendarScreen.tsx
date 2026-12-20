// Calendario del equipo: los entrenamientos y los partidos, por semanas o por meses.
// Arriba van los días, con una marca en los que hay algo, y debajo la lista. Al tocar un día se ve solo ese.
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useEvents } from '../hooks/useEvents';
import { addDays, mondayOf, toDate, toDay } from '../days';
import Chip from '../components/Chip';
import EventCard from '../components/EventCard';
import Message from '../components/Message';
import Skeleton from '../components/Skeleton';
import { feedback } from '../components/feedback';
import { fonts, makeStyles, MAX_WIDTH, sizes, useColors } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Calendar'>;

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const format = (day: string, options: Intl.DateTimeFormatOptions) => toDate(day).toLocaleDateString('en-US', options);

export default function CalendarScreen({ navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { rows, loading, error, refreshing, refresh, retry } = useEvents();
  const insets = useSafeAreaInsets();

  const [view, setView] = useState<'week' | 'month'>('month');
  // Un día de la semana o del mes que se mira. null = todavía no se ha movido.
  const [moved, setMoved] = useState<string | null>(null);
  // El día que se ha tocado, para ver solo lo suyo.
  const [picked, setPicked] = useState<string | null>(null);

  if (loading || error) {
    return (
      <View style={[styles.screen, styles.content]}>
        {loading ? (
          <Skeleton cards={4} />
        ) : (
          <Message icon="cloud-offline-outline" text="Could not load the calendar. Check your connection." action="Retry" onPress={retry} />
        )}
      </View>
    );
  }

  // Al entrar se enseña el mes de lo próximo que haya.
  const today = toDay(new Date());
  const shown = moved ?? rows.find(({ event }) => event.day >= today)?.event.day ?? today;
  const month = shown.slice(0, 7);

  // Los días de la cuadrícula: una semana, o las semanas completas que toca el mes.
  const isWeek = view === 'week';
  const days: string[] = [];
  let next = mondayOf(isWeek ? shown : `${month}-01`);
  do {
    for (let i = 0; i < 7; i++) {
      days.push(next);
      next = addDays(next, 1);
    }
  } while (!isWeek && next.startsWith(month));

  const isInside = (day: string) => (isWeek ? days.includes(day) : day.startsWith(month));
  const list = rows.filter(({ event }) => (picked ? event.day === picked : isInside(event.day)));
  const title = isWeek
    ? `${format(days[0], { month: 'short', day: 'numeric' })} – ${format(days[6], { month: 'short', day: 'numeric' })}`
    : format(shown, { month: 'long', year: 'numeric' });

  function move(step: -1 | 1) {
    const date = toDate(shown);
    setMoved(isWeek ? addDays(shown, step * 7) : toDay(new Date(date.getFullYear(), date.getMonth() + step, 1, 12)));
    setPicked(null);
  }

  function changeView(next: 'week' | 'month') {
    // Si hay un día tocado, la vista nueva es la suya.
    setMoved(picked ?? shown);
    setPicked(null);
    setView(next);
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: 16 + insets.bottom }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
    >
      <View style={styles.row}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <StepButton icon="chevron-back" label={isWeek ? 'Previous week' : 'Previous month'} onPress={() => move(-1)} />
        <StepButton icon="chevron-forward" label={isWeek ? 'Next week' : 'Next month'} onPress={() => move(1)} />
      </View>

      <View style={styles.row}>
        <Chip label="Week" selected={isWeek} onPress={() => changeView('week')} />
        <Chip label="Month" selected={!isWeek} onPress={() => changeView('month')} />
      </View>

      <View>
        <View style={styles.week}>
          {WEEKDAYS.map((name) => (
            <Text key={name} style={styles.weekday}>
              {name}
            </Text>
          ))}
        </View>
        <View style={styles.week}>
          {days.map((day) => {
            const events = rows.filter(({ event }) => event.day === day);
            return (
              <Pressable
                key={day}
                onPress={() => setPicked(picked === day ? null : day)}
                disabled={events.length === 0}
                accessibilityRole="button"
                accessibilityLabel={`${format(day, { month: 'long', day: 'numeric' })}. ${events.map(({ event }) => event.title).join('. ') || 'Nothing'}`}
                aria-selected={picked === day}
                style={(s) => [styles.day, day === today && styles.today, picked === day && styles.picked, feedback(s)]}
              >
                <Text style={[styles.dayNumber, !isInside(day) && styles.outside, picked === day && styles.pickedText]}>{Number(day.slice(8))}</Text>
                <View style={styles.marks}>
                  {events.map(({ event }) => (
                    <View key={event.id} style={[styles.mark, event.kind === 'matches' && styles.matchMark, picked === day && styles.pickedMark]} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.mark} />
        <Text style={styles.legend}>Training</Text>
        <View style={[styles.mark, styles.matchMark]} />
        <Text style={styles.legend}>Match</Text>
      </View>

      {list.map(({ event, answer }) => (
        <EventCard
          key={`${event.kind}-${event.id}`}
          event={event}
          answer={answer}
          onPress={() => navigation.navigate(event.kind === 'matches' ? 'Match' : 'Training', { id: event.id })}
        />
      ))}
      {list.length === 0 ? <Message icon="calendar-outline" text={isWeek ? 'Nothing this week.' : 'Nothing this month.'} /> : null}
    </ScrollView>
  );
}

// Flecha para pasar a la semana o al mes de al lado.
function StepButton({ icon, label, onPress }: { icon: 'chevron-back' | 'chevron-forward'; label: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={(s) => [styles.step, feedback(s)]}>
      <Ionicons name={icon} size={22} color={colors.accent} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontFamily: fonts.title, fontSize: sizes.title, lineHeight: sizes.title + 4, letterSpacing: 1, color: colors.text },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: colors.surfaceAlt },
  week: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', fontFamily: fonts.bold, fontSize: 12, color: colors.muted, paddingBottom: 4 },
  day: { width: `${100 / 7}%`, height: 52, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 10, borderWidth: 1, borderColor: 'transparent' },
  today: { borderColor: colors.accent },
  picked: { backgroundColor: colors.lime },
  dayNumber: { fontFamily: fonts.title, fontSize: 22, lineHeight: 24, color: colors.text },
  outside: { color: colors.muted, opacity: 0.5 },
  pickedText: { color: colors.onLime },
  marks: { flexDirection: 'row', gap: 3, height: 6 },
  // Una marca por entrenamiento (gris) o partido (lima).
  mark: { width: 16, height: 6, borderRadius: 3, backgroundColor: colors.muted },
  matchMark: { backgroundColor: colors.accent },
  pickedMark: { backgroundColor: colors.onLime },
  legend: { fontFamily: fonts.text, fontSize: sizes.small, color: colors.muted, marginRight: 8 },
}));
