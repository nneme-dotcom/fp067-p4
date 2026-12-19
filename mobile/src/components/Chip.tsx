// Etiqueta redondeada. Si recibe onPress es un filtro que se puede activar y desactivar.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, makeStyles, sizes, useColors } from '../theme';
import { feedback } from './feedback';

type Props = {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  selected?: boolean;
  onPress?: () => void;
};

export default function Chip({ label, icon, selected, onPress }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const content = (
    <>
      {icon ? <Ionicons name={icon} size={14} color={selected ? colors.onLime : colors.accent} /> : null}
      <Text style={[styles.text, selected && styles.textSelected]}>{label}</Text>
    </>
  );

  // Etiqueta fija (solo informa)
  if (!onPress) return <View style={styles.chip}>{content}</View>;

  // Filtro: se marca en lima cuando está activo
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      aria-selected={selected}
      style={(state) => [styles.chip, selected && styles.chipSelected, feedback(state)]}
    >
      {content}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipSelected: { backgroundColor: colors.lime, borderColor: colors.accent },
  text: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.text },
  textSelected: { color: colors.onLime },
}));
