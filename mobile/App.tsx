// Punto de entrada: carga las fuentes y la jugadora guardada, prepara los avisos push y monta la navegación.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, PermissionsAndroid, Platform, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { createNavigationContainerRef, DarkTheme, DefaultTheme, LinkingOptions, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  RemoteMessage,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import { useFonts } from 'expo-font';
// Importo cada fuente por su ruta: así solo entran en la app los dos pesos de Inter que uso,
// y no los 18 del paquete.
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue/400Regular';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import Ionicons from '@expo/vector-icons/Ionicons';
import TrainingsScreen from './src/screens/TrainingsScreen';
import TrainingScreen from './src/screens/TrainingScreen';
import MatchScreen from './src/screens/MatchScreen';
import ChoosePlayerScreen from './src/screens/ChoosePlayerScreen';
import CalendarScreen from './src/screens/CalendarScreen';
import DrillsScreen from './src/screens/DrillsScreen';
import DetailScreen from './src/screens/DetailScreen';
import VideoScreen from './src/screens/VideoScreen';
import { RootStackParamList } from './src/navigation/types';
import { Player } from './src/models/player';
import { loadSavedPlayer, savePlayer } from './src/services/players';
import { saveDevice } from './src/services/devices';
import { PlayerContext, PushStatus } from './src/PlayerContext';
import NoticeBanner, { Notice, NoticeTarget } from './src/components/NoticeBanner';
import { feedback } from './src/components/feedback';
import { useThemeChoice } from './src/hooks/useThemeChoice';
import { fonts, ThemeContext, themes } from './src/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();

// Permite navegar desde fuera de una pantalla: lo necesito para abrir un entrenamiento o un partido al tocar un aviso.
const navigationRef = createNavigationContainerRef<RootStackParamList>();

// Los avisos push de esta app son solo para Android.
const HAS_PUSH = Platform.OS === 'android';

// APP EN SEGUNDO PLANO O CERRADA: Android enseña la notificación por su cuenta.
// Esta función tiene que estar fuera del componente, porque con la app cerrada no se pinta ninguna pantalla.
if (HAS_PUSH) {
  setBackgroundMessageHandler(getMessaging(), async (message) => {
    console.log('Push received in the background:', message.data);
  });
}

// Pide permiso para enseñar notificaciones. Solo hace falta desde Android 13 (versión 33).
async function askPermission(): Promise<boolean> {
  if (Number(Platform.Version) < 33) return true;
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

// De qué habla un aviso: sus datos llevan el id del entrenamiento o el del partido.
// Los mensajes de prueba de la consola de Firebase no llevan ninguno.
function targetOf(message: RemoteMessage | null): NoticeTarget | undefined {
  const { trainingId, matchId } = message?.data ?? {};
  if (typeof trainingId === 'string') return { screen: 'Training', id: trainingId };
  if (typeof matchId === 'string') return { screen: 'Match', id: matchId };
  return undefined;
}

// Abre el entrenamiento o el partido. `openedAt` hace que se vuelva a leer aunque ya estuviera en pantalla.
function openTarget(target: NoticeTarget | undefined) {
  if (target && navigationRef.isReady()) navigationRef.navigate(target.screen, { id: target.id, openedAt: Date.now() });
}

const openFromMessage = (message: RemoteMessage | null) => openTarget(targetOf(message));

// Direcciones de cada pantalla en la web.
const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [],
  config: {
    initialRouteName: 'Trainings',
    screens: {
      Trainings: '',
      ChoosePlayer: 'player',
      Training: { path: 'training/:id', parse: { openedAt: Number } },
      Match: { path: 'match/:id', parse: { openedAt: Number } },
      Calendar: 'calendar',
      Drills: 'drills',
      Detail: 'drill/:id',
      Video: 'drill/:id/video',
    },
  },
};

export default function App() {
  // Las fuentes de la app y la de los iconos, antes de pintar nada.
  const [fontsLoaded] = useFonts({ BebasNeue_400Regular, Inter_400Regular, Inter_700Bold, ...Ionicons.font });

  const { theme, toggleTheme, themeLoaded } = useThemeChoice();
  const colors = themes[theme];

  // La jugadora que usa este móvil (null = todavía no ha elegido).
  const [player, setPlayer] = useState<Player | null>(null);
  const [playerLoaded, setPlayerLoaded] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushStatus>('pending');
  // Aviso recibido con la app abierta.
  const [notice, setNotice] = useState<Notice | null>(null);
  const [noticeCount, setNoticeCount] = useState(0);
  // La jugadora de ahora mismo, para saber si ha cambiado mientras se esperaba el token.
  const currentPlayer = useRef<Player | null>(null);
  currentPlayer.current = player;

  // Al abrir la app se recupera la jugadora guardada. Si falla la lectura, se vuelve a preguntar.
  useEffect(() => {
    loadSavedPlayer()
      .then(setPlayer)
      .catch(() => setPlayer(null))
      .finally(() => setPlayerLoaded(true));
  }, []);

  function choosePlayer(next: Player) {
    setPlayer(next);
    savePlayer(next).catch((error) => console.warn('Could not save the player:', error));
  }

  // REGISTRO: pide permiso, obtiene el token de este móvil y lo guarda en `devices` a nombre de la jugadora.
  const registerPush = useCallback(async () => {
    if (!HAS_PUSH || !player) return;
    setPushStatus('pending');
    try {
      const allowed = await askPermission();
      // El token se guarda aunque no haya permiso: con la app abierta los avisos llegan igual.
      const token = await getToken(getMessaging());
      // Si mientras tanto se ha elegido a otra jugadora, este registro ya no vale: lo hace el de la nueva.
      if (currentPlayer.current?.id !== player.id) return;
      await saveDevice(token, player.id);
      setPushStatus(allowed ? 'ready' : 'denied');
    } catch (error) {
      console.warn('Could not register this device:', error);
      setPushStatus('error');
    }
  }, [player]);

  // Se registra al saber quién es la jugadora y cada vez que se cambia. Firebase puede renovar
  // el token en cualquier momento: cuando pasa, se guarda el nuevo.
  useEffect(() => {
    if (!HAS_PUSH || !player) return;
    registerPush();
    return onTokenRefresh(getMessaging(), (token) => {
      saveDevice(token, player.id).catch((error) => console.warn('Could not save the new token:', error));
    });
  }, [player, registerPush]);

  useEffect(() => {
    if (!HAS_PUSH) return;
    // APP ABIERTA: Android no enseña nada, así que la app pinta su propio cartel.
    const stopMessages = onMessage(getMessaging(), (message) => {
      const target = targetOf(message);
      setNotice({ title: message.notification?.title ?? 'VBE Eagles', body: message.notification?.body ?? '', target });
      if (target) setNoticeCount((count) => count + 1);
    });
    // APP EN SEGUNDO PLANO: se ha tocado la notificación y la app vuelve a primer plano.
    const stopOpened = onNotificationOpenedApp(getMessaging(), openFromMessage);
    return () => {
      stopMessages();
      stopOpened();
    };
  }, []);

  // Al volver a la app sin tocar el aviso, las pantallas también vuelven a leer los datos.
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNoticeCount((count) => count + 1);
    });
    return () => listener.remove();
  }, []);

  // APP CERRADA: si se ha abierto tocando una notificación, aquí se recupera.
  // Se llama cuando la navegación ya está lista para cambiar de pantalla.
  function handleNavigationReady() {
    if (!HAS_PUSH) return;
    getInitialNotification(getMessaging())
      .then(openFromMessage)
      .catch((error) => console.warn('Could not read the initial notification:', error));
  }

  if (!fontsLoaded || !playerLoaded || !themeLoaded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      <SafeAreaProvider>
        <PlayerContext.Provider value={{ player, choosePlayer, pushStatus, noticeCount, retryPush: registerPush }}>
          <NavigationContainer
            ref={navigationRef}
            onReady={handleNavigationReady}
            theme={theme === 'dark' ? DarkTheme : DefaultTheme}
            linking={linking}
            // Título de la pestaña del navegador: el nombre del drill y el del club.
            documentTitle={{ formatter: (options) => (options?.title ? `${options.title} · VBE Eagles` : 'VBE Eagles Drills') }}
          >
            <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
            <Stack.Navigator
              initialRouteName="Trainings"
              screenOptions={({ navigation }) => ({
                // Cabecera del color del fondo, con el título y la flecha en lima.
                headerStyle: { backgroundColor: colors.background },
                headerTintColor: colors.accent,
                headerTitleStyle: { fontFamily: fonts.title, fontSize: 24 },
                headerShadowVisible: false,
                animation: 'slide_from_right',
                // Botón «Home» a la derecha para volver al inicio desde cualquier pantalla.
                headerRight: () => (
                  <Pressable
                    onPress={() => navigation.popToTop()}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Home"
                    style={(state) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 8, padding: 4, borderRadius: 6 }, feedback(state)]}
                  >
                    <Ionicons name="home-outline" size={18} color={colors.accent} />
                    <Text style={{ color: colors.accent, fontFamily: fonts.bold, fontSize: 15 }}>Home</Text>
                  </Pressable>
                ),
              })}
            >
              {/* headerTitle es el título de la cabecera; title (el nombre del drill, lo pone cada pantalla)
                  es el de la pestaña del navegador */}
              <Stack.Screen
                name="Trainings"
                component={TrainingsScreen}
                options={{
                  headerTitle: 'VBE Eagles',
                  // En el inicio, en lugar de «Home», el botón del tema.
                  headerRight: () => (
                    <Pressable
                      onPress={toggleTheme}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
                      style={(state) => [{ marginRight: 8, padding: 4, borderRadius: 6 }, feedback(state)]}
                    >
                      <Ionicons name={theme === 'dark' ? 'sunny-outline' : 'moon-outline'} size={22} color={colors.accent} />
                    </Pressable>
                  ),
                }}
              />
              <Stack.Screen name="ChoosePlayer" component={ChoosePlayerScreen} options={{ headerTitle: 'Player' }} />
              {/* getId: una pantalla por entrenamiento. Si ya está abierta se reutiliza, y dos distintos nunca comparten datos */}
              <Stack.Screen
                name="Training"
                component={TrainingScreen}
                getId={({ params }) => params.id}
                options={{ headerTitle: 'Training' }}
              />
              <Stack.Screen name="Match" component={MatchScreen} getId={({ params }) => params.id} options={{ headerTitle: 'Match' }} />
              <Stack.Screen name="Calendar" component={CalendarScreen} options={{ headerTitle: 'Calendar' }} />
              <Stack.Screen name="Drills" component={DrillsScreen} options={{ headerTitle: 'Drills' }} />
              <Stack.Screen name="Detail" component={DetailScreen} options={{ headerTitle: 'Drill' }} />
              <Stack.Screen name="Video" component={VideoScreen} options={{ headerTitle: 'Video' }} />
            </Stack.Navigator>
          </NavigationContainer>
          {notice ? (
            <NoticeBanner
              notice={notice}
              onClose={() => setNotice(null)}
              onOpen={() => {
                setNotice(null);
                openTarget(notice.target);
              }}
            />
          ) : null}
        </PlayerContext.Provider>
      </SafeAreaProvider>
    </ThemeContext.Provider>
  );
}
