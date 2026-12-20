// Barra fija de abajo con mi respuesta y los dos botones. Es la misma en los entrenamientos y en los partidos.
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Answer, CallUpKind } from '../models/callUp';
import { saveAnswer } from '../services/responses';
import { usePlayer } from '../PlayerContext';
import AnswerTag from './AnswerTag';
import { feedback } from './feedback';
import { fonts, makeStyles, sizes, useColors } from '../theme';

type Props = {
  kind: CallUpKind;
  id: string;
  calledIds: string[];
  answer: Answer | null;
  /** Se llama con la respuesta nueva cuando ya está guardada. */
  onSaved: (answer: Answer) => void;
};

export default function AnswerBar({ kind, id, calledIds, answer, onSaved }: Props) {
  const styles = useStyles();
  const { player } = usePlayer();
  const insets = useSafeAreaInsets();
  // La respuesta que se está guardando (para bloquear los botones) y si ha fallado al guardar.
  const [saving, setSaving] = useState<Answer | null>(null);
  const [saveError, setSaveError] = useState(false);

  async function respond(next: Answer) {
    if (!player) return;
    setSaving(next);
    setSaveError(false);
    try {
      await saveAnswer(kind, id, player.id, next);
      onSaved(next);
    } catch {
      setSaveError(true);
    }
    setSaving(null);
  }

  // Solo responde quien está convocada (el entrenador puede haberla quitado después del aviso).
  const called = player !== null && calledIds.includes(player.id);
  const name = kind === 'matches' ? 'match' : 'training';

  return (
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
        <Text style={styles.muted}>{player ? `You are not called up for this ${name}.` : 'Go to Home and pick your name to answer.'}</Text>
      )}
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
  text: { fontFamily: fonts.text, fontSize: sizes.body, lineHeight: 24, color: colors.text },
  muted: { fontFamily: fonts.text, fontSize: sizes.body, color: colors.muted },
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
