// Hace aparecer su contenido con un fundido y un pequeño desplazamiento hacia arriba.
// `delay` (en ms) sirve para que las tarjetas de la lista salgan una detrás de otra.
// Con `enabled={false}` el contenido sale ya visible, sin animación.
// Uso la API Animated que viene con React Native (sin librerías extra).
import { ReactNode, useEffect, useRef } from 'react';
import { Animated, Platform, StyleProp, ViewStyle } from 'react-native';

type Props = { children: ReactNode; delay?: number; enabled?: boolean; style?: StyleProp<ViewStyle> };

export default function FadeIn({ children, delay = 0, enabled = true, style }: Props) {
  // 0 = invisible y algo más abajo; 1 = en su sitio.
  const progress = useRef(new Animated.Value(enabled ? 0 : 1)).current;

  useEffect(() => {
    if (!enabled) return;
    // En el móvil, el «native driver» mueve la animación fuera del hilo de JavaScript; en la web no existe.
    Animated.timing(progress, { toValue: 1, duration: 260, delay, useNativeDriver: Platform.OS !== 'web' }).start();
    // Solo al montar: si `enabled` cambia después, las tarjetas que ya están no se vuelven a animar.
  }, []);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>{children}</Animated.View>;
}
