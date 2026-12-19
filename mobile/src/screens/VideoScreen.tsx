// Pantalla del reproductor: el vídeo MP4 del drill (su URL viene de Firestore, campo videoUrl)
// con controles propios: Play/Pause (el principal), −5 s y +5 s, y debajo Restart, Mute y Fullscreen.
// También se puede tocar el vídeo para pausarlo y tocar la barra de progreso para saltar a un punto.
// Uso expo-video: funciona igual en el móvil y en la web, donde es una etiqueta <video>.
import { ComponentRef, useEffect, useRef } from 'react';
import { ActivityIndicator, GestureResponderEvent, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import Ionicons from '@expo/vector-icons/Ionicons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { Drill } from '../models/drill';
import { useDrill } from '../hooks/useDrill';
import { feedback } from '../components/feedback';
import { fonts, makeStyles, MAX_WIDTH, sizes, useColors } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Video'>;

// Segundos que avanzan o retroceden los botones −5 s y +5 s.
const STEP = 5;

// Alto que dejo libre para la cabecera, el título, la barra de progreso y los botones,
// así el vídeo y los controles caben juntos en la pantalla (también en un portátil).
const RESERVED_HEIGHT = 340;

// Pasa segundos a «m:ss» (por ejemplo 65 → «1:05»).
function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// La pantalla carga el drill por su id y, cuando lo tiene, monta el reproductor.
export default function VideoScreen({ route, navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { drill, loading, error } = useDrill(route.params.id);

  // El nombre del drill en la pestaña del navegador.
  useEffect(() => {
    if (drill) navigation.setOptions({ title: `${drill.name} · Video` });
  }, [drill, navigation]);

  if (loading) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  if (!drill || !drill.videoUrl) {
    return (
      <View style={[styles.screen, styles.center]}>
        {drill ? <Text style={styles.title}>{drill.name}</Text> : null}
        <Text style={styles.muted}>
          {error ? 'Could not load this drill.' : drill ? 'This drill has no video yet.' : 'This drill does not exist.'}
        </Text>
      </View>
    );
  }

  return <VideoPlayer drill={drill} videoUrl={drill.videoUrl} />;
}

function VideoPlayer({ drill, videoUrl }: { drill: Drill; videoUrl: string }) {
  const styles = useStyles();
  const colors = useColors();
  const view = useRef<VideoView>(null);
  // La barra de progreso, para medir dónde está en la pantalla.
  const bar = useRef<ComponentRef<typeof View>>(null);

  // Ancho del vídeo: el de la pantalla menos los márgenes, sin pasar del máximo
  // y sin que su alto (16:9) empuje los botones fuera de la pantalla.
  const { width, height } = useWindowDimensions();
  const videoWidth = Math.min(width - 32, MAX_WIDTH, Math.max(240, ((height - RESERVED_HEIGHT) * 16) / 9));

  // El reproductor: se crea con la URL del vídeo y avisa del tiempo cada cuarto de segundo.
  const player = useVideoPlayer(videoUrl, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.25;
  });

  // Estado del reproductor que se ve en los botones: si está en marcha, si está en silencio y el tiempo.
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { muted } = useEvent(player, 'mutedChange', { muted: player.muted });
  const { currentTime } = useEvent(player, 'timeUpdate', {
    currentTime: player.currentTime,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
    bufferedPosition: 0,
  });
  const duration = player.duration || 0;
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  // Reproducir o pausar. Si el vídeo ha terminado, vuelve a empezar.
  function togglePlay() {
    if (isPlaying) {
      player.pause();
      return;
    }
    if (duration > 0 && player.currentTime >= duration - 0.1) player.currentTime = 0;
    player.play();
  }

  // Volver al principio y reproducir.
  function restart() {
    player.currentTime = 0;
    player.play();
  }

  // Al tocar la barra de progreso, salta a ese punto del vídeo.
  // Mido la barra en la pantalla y comparo con la x del toque (funciona igual en el móvil y en la web).
  function seekTo(event: GestureResponderEvent) {
    const touchX = event.nativeEvent.pageX;
    bar.current?.measureInWindow((x, _y, barWidth) => {
      if (barWidth > 0 && duration > 0) {
        const fraction = Math.min(1, Math.max(0, (touchX - x) / barWidth));
        player.currentTime = fraction * duration;
      }
    });
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={[styles.title, { width: videoWidth }]} accessibilityRole="header">
        {drill.name}
      </Text>

      {/* El vídeo: tocarlo lo pausa o lo reproduce. Pausado, enseña un play grande encima. */}
      <Pressable
        onPress={togglePlay}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}
        style={[styles.player, { width: videoWidth }]}
      >
        <VideoView
          ref={view}
          player={player}
          style={styles.video}
          contentFit="contain"
          nativeControls={false}
          fullscreenOptions={{ enable: true }}
          pointerEvents="none"
        />
        {!isPlaying ? (
          <View style={styles.overlay} pointerEvents="none">
            <View style={styles.overlayCircle}>
              <Ionicons name="play" size={30} color={colors.onLime} style={{ marginLeft: 4 }} />
            </View>
          </View>
        ) : null}
      </Pressable>

      {/* Barra de progreso (se puede tocar para saltar) y tiempos */}
      <View style={{ width: videoWidth, gap: 6 }}>
        <Pressable
          ref={bar}
          onPress={seekTo}
          accessibilityRole="adjustable"
          accessibilityLabel="Video progress"
          accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(currentTime) }}
          style={styles.bar}
        >
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${progress * 100}%` }]} />
          </View>
        </Pressable>
        <View style={styles.times}>
          <Text style={styles.time}>{clock(currentTime)}</Text>
          <Text style={styles.time}>{clock(duration)}</Text>
        </View>
      </View>

      {/* Controles principales: −5 s, Play/Pause (grande) y +5 s */}
      <View style={styles.mainControls}>
        <RoundButton icon="play-back" label={`Back ${STEP} seconds`} text={`−${STEP} s`} onPress={() => player.seekBy(-STEP)} />
        <Pressable
          onPress={togglePlay}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          style={(s) => [styles.playButton, feedback(s)]}
        >
          <Ionicons name={isPlaying ? 'pause' : 'play'} size={32} color={colors.onLime} style={!isPlaying && { marginLeft: 4 }} />
        </Pressable>
        <RoundButton icon="play-forward" label={`Forward ${STEP} seconds`} text={`+${STEP} s`} onPress={() => player.seekBy(STEP)} />
      </View>

      {/* Controles secundarios, más discretos. Los vídeos de los drills no tienen sonido,
          pero Mute funciona con cualquier vídeo. */}
      <View style={styles.extraControls}>
        <TextButton icon="refresh" text="Restart" onPress={restart} />
        <TextButton icon={muted ? 'volume-mute' : 'volume-high'} text={muted ? 'Unmute' : 'Mute'} onPress={() => (player.muted = !muted)} />
        <TextButton icon="expand" text="Fullscreen" onPress={() => view.current?.enterFullscreen()} />
      </View>
    </ScrollView>
  );
}

type Icon = keyof typeof Ionicons.glyphMap;

// Botón redondo con contorno lima (−5 s y +5 s).
function RoundButton({ icon, label, text, onPress }: { icon: Icon; label: string; text: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={(s) => [styles.roundButton, feedback(s)]}>
      <Ionicons name={icon} size={18} color={colors.accent} />
      <Text style={styles.roundText}>{text}</Text>
    </Pressable>
  );
}

// Botón discreto: icono y texto, sin fondo (Restart, Mute y Fullscreen).
function TextButton({ icon, text, onPress }: { icon: Icon; text: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={text} style={(s) => [styles.textButton, feedback(s)]}>
      <Ionicons name={icon} size={18} color={colors.muted} />
      <Text style={styles.textButtonText}>{text}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  content: { padding: 16, gap: 14, alignItems: 'center' },
  title: { fontFamily: fonts.title, fontSize: sizes.title, lineHeight: sizes.title + 2, letterSpacing: 1, color: colors.accent },
  muted: { fontFamily: fonts.text, fontSize: sizes.body, color: colors.muted },
  player: { aspectRatio: 16 / 9, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  video: { width: '100%', height: '100%' },
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0, 0, 0, 0.25)' },
  overlayCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  // La zona que se toca es más alta que la barra que se ve, para acertar con el dedo.
  bar: { paddingVertical: 8, justifyContent: 'center' },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.accent },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.muted },
  mainControls: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  playButton: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  roundButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  roundText: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.accent },
  extraControls: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  textButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  textButtonText: { fontFamily: fonts.bold, fontSize: sizes.small, color: colors.muted },
}));
