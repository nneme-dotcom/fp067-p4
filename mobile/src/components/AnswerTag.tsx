// Etiqueta con la respuesta de la jugadora a un entrenamiento.
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Answer } from '../models/training';
import { fonts, makeStyles, sizes, useColors } from '../theme';

export default function AnswerTag({ answer }: { answer: Answer | null }) {
  const styles = useStyles();
  const colors = useColors();
  const color = answer === 'going' ? colors.accent : colors.text;
  const icon = answer === 'going' ? 'checkmark-circle' : answer === 'notGoing' ? 'close-circle' : 'help-circle-outline';
  const text = answer === 'going' ? 'Going' : answer === 'notGoing' ? 'Not going' : 'No answer yet';
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={16} color={color} />
      <Text style={[styles.text, { color }]}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  text: { fontFamily: fonts.bold, fontSize: sizes.small },
}));
