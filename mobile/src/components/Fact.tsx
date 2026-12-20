// Un dato de un entrenamiento o de un partido, con su icono.
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, makeStyles, useColors } from '../theme';

export default function Fact({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={18} color={colors.accent} />
      <Text style={styles.factText}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  fact: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  factText: { flex: 1, fontFamily: fonts.bold, fontSize: 16, color: colors.text },
}));
