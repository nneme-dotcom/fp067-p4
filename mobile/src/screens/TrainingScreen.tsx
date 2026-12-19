// Un entrenamiento: fecha, lugar, notas, sus drills en orden y los botones para decir si voy o no.
// Es la pantalla que se abre al tocar un aviso.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { Drill } from '../models/drill';
import { Answer, Training } from '../models/training';
import { getDrill } from '../services/drills';
import { getAnswer, getTraining, saveAnswer } from '../services/trainings';
import { usePlayer } from '../PlayerContext';
import { formatDay, formatTime } from '../dates';
import AnswerTag from '../components/AnswerTag';
import DrillCard from '../components/DrillCard';
import Message from '../components/Message';
import { feedback } from '../components/feedback';
import { fonts, makeStyles, MAX_WIDTH, sizes, useColors } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Training'>;

export default function TrainingScreen({ route, navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { id, openedAt } = route.params;
  const { player, noticeCount } = usePlayer();
  const playerId = player?.id;

  const [training, setTraining] = useState<Training | null>(null);
  const [drills, setDrills] = useState<Drill[]>([]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  // La respuesta que se está guardando (para bloquear los botones) y si ha fallado al guardar.
  const [saving, setSaving] = useState<Answer | null>(null);
  const [saveError, setSaveError] = useState(false);
  const insets = useSafeAreaInsets();
  // Número de la última lectura. Si empieza otra, el resultado de la anterior se descarta.
  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    const thisLoad = ++lastLoad.current;
    try {
      const found = await getTraining(id);
      const list = await Promise.all((found?.drillIds ?? []).map((drillId) => getDrill(drillId)));
      const saved = found && playerId ? await getAnswer(id, playerId) : null;
      if (thisLoad !== lastLoad.current) return;

      setTraining(found);
      // getDrill devuelve null si el drill está retirado o ya no existe: esos no se enseñan.
      setDrills(list.filter((drill) => drill !== null));
      setAnswer(saved);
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

  async function respond(next: Answer) {
    if (!playerId) return;
    setSaving(next);
    setSaveError(false);
    try {
      await saveAnswer(id, playerId, next);
      setAnswer(next);
      // Se vuelve a leer: una lectura empezada antes de guardar traería la respuesta anterior.
      load();
    } catch {
      setSaveError(true);
    }
    setSaving(null);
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
        <Message icon="calendar-outline" text="This training no longer exists." action="My trainings" onPress={() => navigation.popToTop()} />
      </View>
    );
  }

  // Solo responde quien está convocada (el entrenador puede haberla quitado después del aviso).
  const called = playerId !== undefined && training.calledIds.includes(playerId);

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
        {drills.length === 0 ? <Text style={styles.muted}>The coach has not added any drills yet.</Text> : null}
        {/* El mismo drill puede salir dos veces en un entrenamiento, por eso la posición va en la key */}
        {drills.map((drill, i) => (
          <DrillCard key={`${i}-${drill.id}`} drill={drill} onPress={() => navigation.navigate('Detail', { id: drill.id })} />
        ))}
      </ScrollView>

      {/* Barra fija abajo: mi respuesta y los dos botones */}
      <View style={[styles.bar, { paddingBottom: 12 + insets.bottom }]}>
        {called ? (
          <>
            <View style={styles.answerRow}>
              <Text style={styles.muted}>Your answer</Text>
              <AnswerTag answer={answer} />
            </View>
            {saveError ? <Text style={styles.text}>Could not save your answer. Try again.</Text> : null}
            <View style={styles.buttons}>
              <AnswerButton text="I'm going" selected={answer === 'going'} saving={saving === 'going'} disabled={saving !== null} onPress={() => respond('going')} />
              <AnswerButton text="I can't go" selected={answer === 'notGoing'} saving={saving === 'notGoing'} disabled={saving !== null} onPress={() => respond('notGoing')} />
            </View>
          </>
        ) : (
          <Text style={styles.muted}>{player ? 'You are not called up for this training.' : 'Go to Home and pick your name to answer.'}</Text>
        )}
      </View>
    </View>
  );
}

// Un dato del entrenamiento con su icono.
function Fact({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={18} color={colors.accent} />
      <Text style={styles.factText}>{text}</Text>
    </View>
  );
}

type AnswerButtonProps = { text: string; selected: boolean; saving: boolean; disabled: boolean; onPress: () => void };

// Botón de respuesta: relleno en lima si es la respuesta actual, solo con borde si no.
function AnswerButton({ text, selected, saving, disabled, onPress }: AnswerButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  const color = selected ? colors.onLime : colors.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      aria-selected={selected}
      style={(s) => [styles.button, selected && styles.buttonSelected, feedback(s)]}
    >
      {saving ? <ActivityIndicator color={color} size="small" /> : <Text style={[styles.buttonText, { color }]}>{text}</Text>}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  content: { padding: 16, gap: 14, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  title: { fontFamily: fonts.title, fontSize: sizes.title, lineHeight: sizes.title + 2, letterSpacing: 1, color: colors.accent },
  facts: { gap: 8 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  factText: { flex: 1, fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  notes: { gap: 6, padding: 14, backgroundColor: colors.limeSoft, borderRadius: 10 },
  notesLabel: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.accent },
  text: { fontFamily: fonts.text, fontSize: sizes.body, lineHeight: 24, color: colors.text },
  muted: { fontFamily: fonts.text, fontSize: sizes.body, color: colors.muted },
  sectionTitle: { fontFamily: fonts.title, fontSize: sizes.section, letterSpacing: 1, color: colors.text, marginTop: 8 },
  bar: { gap: 10, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background },
  answerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  buttons: { flexDirection: 'row', gap: 12 },
  button: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: 10,
  },
  buttonSelected: { backgroundColor: colors.lime },
  buttonText: { fontFamily: fonts.bold, fontSize: sizes.body },
}));
