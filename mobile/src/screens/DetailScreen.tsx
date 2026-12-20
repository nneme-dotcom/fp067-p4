// Pantalla de detalle de un drill: todos los campos que vienen de Firestore, ordenados por importancia.
// Al tocar la imagen se amplía (un Modal); el botón de play del centro abre el vídeo.
// En pantallas anchas va en dos columnas: imagen y ficha a la izquierda, texto a la derecha.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { Drill } from '../models/drill';
import { useDrill } from '../hooks/useDrill';
import Chip from '../components/Chip';
import FadeIn from '../components/FadeIn';
import { feedback } from '../components/feedback';
import { fonts, groupColors, makeStyles, MAX_WIDTH, MAX_WIDTH_WIDE, sizes, useColors, WIDE } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Detail'>;

// Pasa un texto de varias líneas a una lista de líneas, sin las vacías.
const toLines = (text?: string) => (text ?? '').split('\n').filter((line) => line.trim() !== '');

export default function DetailScreen({ route, navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { id } = route.params;
  const { drill, loading, error } = useDrill(id);
  // true cuando la imagen está ampliada.
  const [zoomed, setZoomed] = useState(false);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;

  // El nombre del drill en la pestaña del navegador (y en el menú de «atrás» del móvil).
  useEffect(() => {
    if (drill) navigation.setOptions({ title: drill.name });
  }, [drill, navigation]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  if (!drill) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>{error ? 'Could not load this drill.' : 'This drill does not exist.'}</Text>
        <Pressable onPress={() => navigation.popTo('Drills')} accessibilityRole="button" style={(s) => [styles.button, feedback(s)]}>
          <Text style={styles.buttonText}>Back to the drills</Text>
        </Pressable>
      </View>
    );
  }

  const watch = () => navigation.navigate('Video', { id: drill.id });

  // Parte visual: imagen con play, botón del vídeo (en pantallas anchas) y ficha rápida.
  const media = (
    <View style={styles.block}>
      {drill.image ? (
        <View>
          {/* Tocar la imagen la amplía a pantalla completa */}
          <Pressable onPress={() => setZoomed(true)} accessibilityRole="button" accessibilityLabel={`Enlarge the court diagram of ${drill.name}`} style={(s) => feedback(s)}>
            <Image source={{ uri: drill.image }} style={styles.image} resizeMode="cover" />
            <View style={styles.expand} pointerEvents="none">
              <Ionicons name="expand" size={18} color="#ffffff" />
            </View>
          </Pressable>
          {/* Botón de play en el centro de la imagen: abre el vídeo */}
          <View style={styles.playOverlay} pointerEvents="box-none">
            <Pressable onPress={watch} accessibilityRole="button" accessibilityLabel={`Watch the video of ${drill.name}`} style={(s) => [styles.playCircle, feedback(s)]}>
              <Ionicons name="play" size={30} color={colors.onLime} style={{ marginLeft: 4 }} />
            </Pressable>
          </View>
        </View>
      ) : null}

      {wide && drill.videoUrl ? <WatchButton onPress={watch} /> : null}

      {/* Ficha rápida: jugadores, pista y material */}
      <View style={styles.facts}>
        <Fact icon="people" label="Players" value={String(drill.players)} big />
        <Fact icon="resize" label="Court" value={drill.space} />
        {drill.equipment ? <Fact icon="basketball-outline" label="Equipment" value={drill.equipment} wide /> : null}
      </View>
    </View>
  );

  // Parte de texto: objetivo destacado, descripción, consignas, secuencia y el resto.
  const info = (
    <View style={styles.block}>
      {/* Objetivo destacado */}
      <View style={styles.objective}>
        <Text style={styles.objectiveLabel}>Objective</Text>
        <Text style={styles.objectiveText}>{drill.objective}</Text>
      </View>

      <Section title="Description">
        {toLines(drill.description).map((line, i) => (
          <Text key={i} style={styles.text}>
            {line}
          </Text>
        ))}
      </Section>

      {/* Consignas: lo que el entrenador dice en pista */}
      {drill.cues ? (
        <Section title="Key points">
          <View style={styles.cueCard}>
            {toLines(drill.cues).map((line, i) => (
              <View key={i} style={styles.listRow}>
                <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
                <Text style={[styles.text, styles.flex]}>{line}</Text>
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {/* Secuencia: pasos numerados en círculos lima */}
      {drill.sequence ? (
        <Section title="Sequence">
          {toLines(drill.sequence).map((line, i) => (
            <View key={i} style={styles.listRow}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>{i + 1}</Text>
              </View>
              <Text style={[styles.text, styles.flex]}>{line}</Text>
            </View>
          ))}
        </Section>
      ) : null}

      <TextSection title="Fixed roles" text={drill.fixedRoles} />
      <TextSection title="Rotating players" text={drill.rotating} />
      <TextSection title="Rotation" text={drill.rotation} />

      {/* Variantes: plegadas al principio, se abren al tocar el título */}
      {drill.progressions ? <Collapsible title="Variants and progressions" lines={toLines(drill.progressions)} /> : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          wide && { maxWidth: MAX_WIDTH_WIDE },
          // En el móvil dejo sitio abajo para el botón fijo «Watch video»
          !wide && drill.videoUrl && { paddingBottom: 96 + insets.bottom },
        ]}
      >
        <FadeIn style={styles.block}>
          <Text style={styles.title} accessibilityRole="header">
            {drill.name}
          </Text>
          <Tags drill={drill} />
          {wide ? (
            <View style={styles.columns}>
              <View style={styles.leftColumn}>{media}</View>
              <View style={styles.flex}>{info}</View>
            </View>
          ) : (
            <>
              {media}
              {info}
            </>
          )}
        </FadeIn>
      </ScrollView>

      {/* Botón fijo abajo en el móvil: el vídeo siempre a mano mientras se lee */}
      {!wide && drill.videoUrl ? (
        <View style={[styles.stickyBar, { paddingBottom: 12 + insets.bottom }]}>
          <WatchButton onPress={watch} />
        </View>
      ) : null}

      {/* Imagen a pantalla completa. Se cierra tocando en cualquier sitio. */}
      <Modal visible={zoomed} transparent animationType="fade" onRequestClose={() => setZoomed(false)}>
        <Pressable style={styles.modal} onPress={() => setZoomed(false)} accessibilityRole="button" accessibilityLabel="Close image">
          {drill.image ? <Image source={{ uri: drill.image }} style={styles.fullImage} resizeMode="contain" /> : null}
          <View style={styles.closeRow}>
            <Ionicons name="close" size={18} color={colors.lime} />
            <Text style={styles.close}>Tap to close</Text>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

// Etiquetas del tipo de drill y del fundamento, bajo el título.
function Tags({ drill }: { drill: Drill }) {
  const styles = useStyles();
  if (!drill.group && !drill.focus) return null;
  return (
    <View style={styles.tags}>
      {drill.group ? (
        <View style={[styles.groupTag, { borderColor: groupColors[drill.group] }]}>
          <View style={[styles.dot, { backgroundColor: groupColors[drill.group] }]} />
          <Text style={styles.groupTagText}>{drill.group}</Text>
        </View>
      ) : null}
      {drill.focus ? <Chip label={`Focus: ${drill.focus}`} icon="locate-outline" /> : null}
    </View>
  );
}

// Botón principal para abrir el vídeo.
function WatchButton({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={(s) => [styles.button, feedback(s)]}>
      <Ionicons name="play" size={18} color={colors.onLime} />
      <Text style={styles.buttonText}>Watch video</Text>
    </Pressable>
  );
}

type FactProps = { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; big?: boolean; wide?: boolean };

// Una casilla de la ficha rápida.
function Fact({ icon, label, value, big, wide }: FactProps) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={[styles.fact, wide && styles.factWide]}>
      <View style={styles.factLabelRow}>
        <Ionicons name={icon} size={14} color={colors.accent} />
        <Text style={styles.factLabel}>{label}</Text>
      </View>
      <Text style={big ? styles.factBig : styles.factValue}>{value}</Text>
    </View>
  );
}

// Un apartado con su título en Bebas Neue.
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

// Apartado de texto simple: un párrafo por línea. Si el campo está vacío, no se pinta nada.
function TextSection({ title, text }: { title: string; text?: string }) {
  const styles = useStyles();
  if (!text) return null;
  return (
    <Section title={title}>
      {toLines(text).map((line, i) => (
        <Text key={i} style={styles.text}>
          {line}
        </Text>
      ))}
    </Section>
  );
}

// Apartado plegable: el título es un botón que enseña u oculta la lista.
function Collapsible({ title, lines }: { title: string; lines: string[] }) {
  const styles = useStyles();
  const colors = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.collapsible}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        aria-expanded={open}
        style={(s) => [styles.collapsibleHeader, feedback(s)]}
      >
        <Text style={[styles.sectionTitle, styles.flex]}>{title}</Text>
        <Text style={styles.collapsibleCount}>{lines.length}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.accent} />
      </Pressable>
      {open
        ? lines.map((line, i) => (
            <View key={i} style={styles.listRow}>
              <Ionicons name="arrow-forward" size={16} color={colors.accent} style={{ marginTop: 3 }} />
              <Text style={[styles.text, styles.flex]}>{line}</Text>
            </View>
          ))
        : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, backgroundColor: colors.background },
  content: { padding: 16, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  block: { gap: 20 },
  flex: { flex: 1 },
  columns: { flexDirection: 'row', gap: 32, alignItems: 'flex-start' },
  leftColumn: { width: 420 },
  title: { fontFamily: fonts.title, fontSize: sizes.title, lineHeight: sizes.title + 2, letterSpacing: 1, color: colors.accent },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -8 },
  groupTag: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  groupTagText: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.text },
  dot: { width: 8, height: 8, borderRadius: 4 },
  image: { width: '100%', aspectRatio: 16 / 9, borderRadius: 10, backgroundColor: colors.surfaceAlt },
  playOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  playCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  expand: { position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0, 0, 0, 0.7)', borderRadius: 6, padding: 6 },
  button: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.lime,
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: fonts.bold, fontSize: sizes.body, color: colors.onLime },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { flexGrow: 1, minWidth: 120, gap: 4, backgroundColor: colors.surfaceAlt, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 12 },
  factWide: { flexBasis: '100%' },
  factLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  factLabel: { fontFamily: fonts.bold, fontSize: sizes.small, letterSpacing: 1, textTransform: 'uppercase', color: colors.muted },
  factValue: { fontFamily: fonts.bold, fontSize: sizes.body, color: colors.text },
  factBig: { fontFamily: fonts.title, fontSize: 34, lineHeight: 36, color: colors.accent },
  objective: { backgroundColor: colors.limeSoft, borderLeftWidth: 4, borderLeftColor: colors.accent, borderRadius: 8, padding: 16, gap: 6 },
  objectiveLabel: { fontFamily: fonts.bold, fontSize: sizes.small, letterSpacing: 2, textTransform: 'uppercase', color: colors.accent },
  objectiveText: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 25, color: colors.text },
  section: { gap: 10 },
  sectionTitle: { fontFamily: fonts.title, fontSize: sizes.section, letterSpacing: 1, color: colors.accent },
  text: { fontFamily: fonts.text, fontSize: sizes.body, lineHeight: 24, color: colors.text },
  listRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  cueCard: { gap: 10, backgroundColor: colors.surfaceAlt, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 14 },
  stepNumber: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  stepNumberText: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.onLime },
  collapsible: { gap: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 8 },
  collapsibleHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4, borderRadius: 6 },
  collapsibleCount: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.muted },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: colors.bar,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  modal: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.95)', alignItems: 'center', justifyContent: 'center', padding: 8 },
  fullImage: { width: '100%', height: '85%' },
  closeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  close: { fontFamily: fonts.bold, fontSize: sizes.body, color: colors.lime },
}));
