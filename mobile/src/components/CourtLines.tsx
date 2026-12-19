// Dibujo de fondo: las líneas de una pista de voleibol vista desde arriba, en un tono muy suave.
// Es solo decoración (no se puede pulsar y los lectores de pantalla lo ignoran).
// Está hecho con Views y bordes, sin librerías de dibujo.
import { StyleSheet, View } from 'react-native';
import { makeStyles } from '../theme';

export default function CourtLines() {
  const styles = useStyles();
  return (
    <View style={styles.wrap} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.court}>
        {/* Líneas de ataque (a 3 m de la red) */}
        <View style={[styles.attack, { left: '33.3%' }]} />
        <View style={[styles.attack, { right: '33.3%' }]} />
        {/* La red, en el centro, más marcada */}
        <View style={styles.net} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  wrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden', alignItems: 'flex-end', justifyContent: 'center' },
  // Pista de 18 x 9 m (proporción 2:1), girada para que asome por la derecha.
  court: {
    width: 360,
    aspectRatio: 2,
    marginRight: -90,
    borderWidth: 2,
    borderColor: colors.courtLine,
    transform: [{ rotate: '-12deg' }],
  },
  attack: { position: 'absolute', top: 0, bottom: 0, borderLeftWidth: 1, borderColor: colors.courtLine },
  net: { position: 'absolute', top: -6, bottom: -6, left: '50%', borderLeftWidth: 3, borderColor: colors.limeSoft },
}));
