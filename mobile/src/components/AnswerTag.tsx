// Etiqueta con la respuesta de la jugadora a un entrenamiento.
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Answer } from '../models/training';
import { colors, fonts, sizes } from '../theme';

export default function AnswerTag({ answer }: { answer: Answer | null }) {
  const color = answer === 'going' ? colors.lime : colors.text;
  const icon = answer === 'going' ? 'checkmark-circle' : answer === 'notGoing' ? 'close-circle' : 'help-circle-outline';
  const text = answer === 'going' ? 'Going' : answer === 'notGoing' ? 'Not going' : 'No answer yet';
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={16} color={color} />
      <Text style={[styles.text, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  text: { fontFamily: fonts.bold, fontSize: sizes.small },
});
