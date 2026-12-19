// Biblioteca de drills: la lista leída de Firebase, agrupada por tipo,
// con buscador y filtros (jugadores, pista y fundamento).
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { Drill } from '../models/drill';
import { getDrills } from '../services/drills';
import Chip from '../components/Chip';
import CourtLines from '../components/CourtLines';
import DrillCard from '../components/DrillCard';
import FadeIn from '../components/FadeIn';
import Skeleton from '../components/Skeleton';
import { feedback } from '../components/feedback';
import { fonts, groupColors, groupOrder, makeStyles, MAX_WIDTH, MAX_WIDTH_WIDE, sizes, useColors, WIDE } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Drills'>;

// Filtro de jugadores: «Up to 8» enseña los drills que se pueden hacer con 8 jugadores o menos.
const PLAYER_LIMITS = [6, 8, 12];
const COURTS = ['Half court', 'Full court'] as const;

// Lo que ha elegido el usuario en el buscador y los filtros (null = sin filtro).
type Filters = { text: string; maxPlayers: number | null; court: string | null; focus: string | null };
const NO_FILTERS: Filters = { text: '', maxPlayers: null, court: null, focus: null };

// ¿Cumple el drill todos los filtros activos?
function matches(drill: Drill, f: Filters) {
  const text = f.text.trim().toLowerCase();
  if (text && !`${drill.name} ${drill.objective}`.toLowerCase().includes(text)) return false;
  if (f.maxPlayers !== null && drill.players > f.maxPlayers) return false;
  if (f.court !== null && drill.space !== f.court) return false;
  if (f.focus !== null && drill.focus !== f.focus) return false;
  return true;
}

// Parte una lista en filas de `size` elementos (para las dos columnas en pantallas anchas).
function chunk<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
  return rows;
}

export default function DrillsScreen({ navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const [drills, setDrills] = useState<Drill[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  // Las tarjetas solo entran con animación al cargar la lista. Después no: la lista
  // monta tarjetas nuevas al hacer scroll y no quiero que aparezcan con retraso.
  const [animate, setAnimate] = useState(true);

  const { width } = useWindowDimensions();
  const columns = width >= WIDE ? 2 : 1;

  // Lee los drills. Se usa al abrir la pantalla, al deslizar hacia abajo y con el botón Retry.
  const load = useCallback(async () => {
    setError(false);
    try {
      setDrills(await getDrills());
    } catch {
      setError(true);
    }
  }, []);

  // Se ejecuta una vez al abrir la pantalla (como componentDidMount).
  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  // Un segundo después de cargar se acaba la animación de entrada.
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => setAnimate(false), 1000);
    return () => clearTimeout(timer);
  }, [loading]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  // Fundamentos que aparecen en los datos, para los chips de filtro (sin repetir y ordenados).
  const focusList = useMemo(
    () => [...new Set(drills.map((d) => d.focus).filter((f): f is string => !!f))].sort(),
    [drills],
  );

  // Secciones de la lista: un grupo por tipo de drill, solo con los drills que cumplen los filtros.
  const visible = drills.filter((d) => matches(d, filters));
  const sections = [...groupOrder, undefined]
    .map((group) => {
      const items = visible.filter((d) => d.group === group);
      return { title: group ?? 'Other', color: group ? groupColors[group] : colors.muted, count: items.length, data: chunk(items, columns) };
    })
    .filter((section) => section.count > 0);

  const filtering = filters.text !== '' || filters.maxPlayers !== null || filters.court !== null || filters.focus !== null;
  // Cambia un filtro; si se toca el que ya estaba activo, se quita.
  const toggle = <K extends keyof Filters>(key: K, value: Filters[K]) =>
    setFilters((f) => ({ ...f, [key]: f[key] === value ? null : value }));

  const header = (
    <View>
      {/* Cabecera grande con las líneas de la pista de fondo */}
      <View style={styles.hero}>
        <CourtLines />
        <Text style={styles.title} accessibilityRole="header">
          Volleyball drills
        </Text>
        {!loading && !error ? (
          <Text style={styles.count}>{filtering ? `${visible.length} of ${drills.length} drills` : `${drills.length} drills`}</Text>
        ) : null}
      </View>

      {/* Buscador */}
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          style={styles.searchInput}
          value={filters.text}
          onChangeText={(text) => setFilters((f) => ({ ...f, text }))}
          placeholder="Search drills"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Search drills"
          autoCorrect={false}
        />
        {filters.text ? (
          <Pressable onPress={() => setFilters((f) => ({ ...f, text: '' }))} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      {/* Filtros: cada fila se desliza en horizontal si no cabe */}
      <FilterRow label="Players">
        {PLAYER_LIMITS.map((n) => (
          <Chip key={n} label={`Up to ${n}`} icon="people-outline" selected={filters.maxPlayers === n} onPress={() => toggle('maxPlayers', n)} />
        ))}
      </FilterRow>
      <FilterRow label="Court">
        {COURTS.map((c) => (
          <Chip key={c} label={c} selected={filters.court === c} onPress={() => toggle('court', c)} />
        ))}
      </FilterRow>
      <FilterRow label="Focus">
        {focusList.map((f) => (
          <Chip key={f} label={f} selected={filters.focus === f} onPress={() => toggle('focus', f)} />
        ))}
      </FilterRow>

      {filtering ? (
        <Pressable onPress={() => setFilters(NO_FILTERS)} accessibilityRole="button" style={(s) => [styles.clear, feedback(s)]}>
          <Ionicons name="close" size={16} color={colors.accent} />
          <Text style={styles.clearText}>Clear filters</Text>
        </Pressable>
      ) : null}
    </View>
  );

  // Mientras carga: la cabecera y tarjetas grises con la forma de la lista.
  if (loading) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        {header}
        <Skeleton />
      </ScrollView>
    );
  }

  return (
    <SectionList
      style={styles.screen}
      contentContainerStyle={[styles.content, columns === 2 && { maxWidth: MAX_WIDTH_WIDE }]}
      sections={sections}
      keyExtractor={(row) => row.map((d) => d.id).join('+')}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={header}
      // Deslizar hacia abajo para volver a leer los drills (en el móvil)
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
      renderSectionHeader={({ section }) => (
        <View style={styles.sectionHeader}>
          <View style={[styles.dot, { backgroundColor: section.color }]} />
          <Text style={styles.sectionTitle} accessibilityRole="header">
            {section.title}
          </Text>
          <Text style={styles.sectionCount}>{section.count}</Text>
        </View>
      )}
      renderItem={({ item: row, index }) => (
        <View style={styles.row}>
          {row.map((drill, i) => (
            <FadeIn key={drill.id} enabled={animate} delay={Math.min((index * columns + i) * 50, 400)} style={styles.cell}>
              <DrillCard drill={drill} onPress={() => navigation.navigate('Detail', { id: drill.id })} />
            </FadeIn>
          ))}
          {/* Hueco vacío para que la última tarjeta de una fila impar no se estire */}
          {row.length < columns ? <View style={styles.cell} /> : null}
        </View>
      )}
      ListEmptyComponent={
        error ? (
          <View style={styles.empty}>
            <Ionicons name="cloud-offline-outline" size={32} color={colors.muted} />
            <Text style={styles.emptyText}>Could not load the drills. Check your connection.</Text>
            <Pressable onPress={refresh} accessibilityRole="button" style={(s) => [styles.retry, feedback(s)]}>
              <Ionicons name="refresh" size={18} color={colors.onLime} />
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{filtering ? 'No drills match these filters.' : 'No drills yet.'}</Text>
          </View>
        )
      }
    />
  );
}

// Una fila de filtros con su título y los chips deslizables.
function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.filterRow}>
      <Text style={styles.filterLabel}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChips}>
        {children}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingTop: 0, gap: 12, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  hero: { marginHorizontal: -16, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 20, overflow: 'hidden' },
  title: { fontFamily: fonts.title, fontSize: sizes.hero, lineHeight: sizes.hero, letterSpacing: 1, color: colors.text },
  count: { fontFamily: fonts.text, fontSize: sizes.small, color: colors.muted, marginTop: 4 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  searchInput: { flex: 1, paddingVertical: 12, fontFamily: fonts.text, fontSize: sizes.body, color: colors.text },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  filterLabel: { width: 72, fontFamily: fonts.bold, fontSize: sizes.small, letterSpacing: 1, textTransform: 'uppercase', color: colors.muted },
  filterChips: { gap: 8, paddingRight: 16 },
  clear: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 6, borderRadius: 6 },
  clearText: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.accent },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  sectionTitle: { fontFamily: fonts.title, fontSize: sizes.section, letterSpacing: 1, color: colors.text },
  sectionCount: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.muted },
  row: { flexDirection: 'row', gap: 12 },
  cell: { flex: 1 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 32 },
  emptyText: { fontFamily: fonts.text, fontSize: sizes.body, color: colors.muted, textAlign: 'center' },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.lime, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 16 },
  retryText: { fontFamily: fonts.bold, color: colors.onLime },
}));
