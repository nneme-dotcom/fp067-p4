// Lista de jugadoras para elegir quién usa este móvil. No hay login: la elección se guarda en el dispositivo.
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Player } from '../models/player';
import { getPlayers } from '../services/players';
import { usePlayer } from '../PlayerContext';
import { feedback } from './feedback';
import Message from './Message';
import Skeleton from './Skeleton';
import { fonts, makeStyles, MAX_WIDTH, sizes, useColors } from '../theme';

export default function PlayerList({ onChosen }: { onChosen?: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { player: current, choosePlayer } = usePlayer();
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const insets = useSafeAreaInsets();

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setPlayers(await getPlayers());
    } catch {
      setError(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function choose(player: Player) {
    choosePlayer(player);
    onChosen?.();
  }

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: 16 + insets.bottom }]}
      data={loading || error ? [] : players}
      keyExtractor={(player) => player.id}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            Who are you?
          </Text>
          <Text style={styles.text}>Pick your name to see your trainings and get notified when you are called up.</Text>
        </View>
      }
      renderItem={({ item }) => {
        const selected = item.id === current?.id;
        return (
          <Pressable
            onPress={() => choose(item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, number ${item.number}`}
            aria-selected={selected}
            style={(s) => [styles.card, selected && styles.cardSelected, feedback(s)]}
          >
            <Text style={styles.number}>{item.number}</Text>
            <Text style={styles.name}>{item.name}</Text>
            {selected ? <Ionicons name="checkmark-circle" size={22} color={colors.accent} /> : null}
          </Pressable>
        );
      }}
      ListEmptyComponent={
        loading ? (
          <Skeleton />
        ) : error ? (
          <Message icon="cloud-offline-outline" text="Could not load the players. Check your connection." action="Retry" onPress={load} />
        ) : (
          <Message icon="people-outline" text="There are no players yet." action="Refresh" onPress={load} />
        )
      }
    />
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 10, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  header: { gap: 8, marginBottom: 10 },
  title: { fontFamily: fonts.title, fontSize: sizes.hero, lineHeight: sizes.hero, letterSpacing: 1, color: colors.text },
  text: { fontFamily: fonts.text, fontSize: sizes.body, lineHeight: 22, color: colors.muted },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
  },
  cardSelected: { borderColor: colors.accent },
  number: { width: 44, fontFamily: fonts.title, fontSize: 34, lineHeight: 38, color: colors.accent },
  name: { flex: 1, fontFamily: fonts.bold, fontSize: 16, color: colors.text },
}));
