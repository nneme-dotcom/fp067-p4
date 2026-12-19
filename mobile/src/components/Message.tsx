// Mensaje en el centro de la pantalla (lista vacía, fallo de conexión…), con un botón si se puede hacer algo.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { feedback } from './feedback';
import { fonts, makeStyles, sizes, useColors } from '../theme';

type Props = { icon: keyof typeof Ionicons.glyphMap; text: string; action?: string; onPress?: () => void };

export default function Message({ icon, text, action, onPress }: Props) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.box}>
      <Ionicons name={icon} size={32} color={colors.muted} />
      <Text style={styles.text}>{text}</Text>
      {action ? (
        <Pressable onPress={onPress} accessibilityRole="button" style={(s) => [styles.button, feedback(s)]}>
          <Text style={styles.buttonText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  box: { alignItems: 'center', gap: 12, paddingVertical: 32, paddingHorizontal: 24 },
  text: { fontFamily: fonts.text, fontSize: sizes.body, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  button: { backgroundColor: colors.lime, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 16 },
  buttonText: { fontFamily: fonts.bold, fontSize: sizes.body, color: colors.onLime },
}));
