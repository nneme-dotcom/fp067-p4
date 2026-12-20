// Colores, fuentes y tamaños de la app. Los colores son los mismos de la web (ver web/src/styles.scss).
import { createContext, useContext } from 'react';
import { DrillGroup } from './models/drill';

const dark = {
  background: '#000000',
  surfaceAlt: '#1b1d1d',
  border: '#2c3030',
  /** Fondo de los botones y lo marcado, igual en los dos temas. Encima, el texto va con onLime. */
  lime: '#cddc39',
  onLime: '#000000',
  limeSoft: 'rgba(205, 220, 57, 0.14)',
  /** Títulos, iconos, enlaces y bordes marcados. */
  accent: '#cddc39',
  text: '#ffffff',
  muted: '#a0a6a6',
  courtLine: 'rgba(205, 220, 57, 0.18)',
  /** Barra fija de abajo, un poco transparente. */
  bar: 'rgba(0, 0, 0, 0.92)',
};

export type Colors = typeof dark;

// El lima no se lee sobre blanco: en el tema claro los textos van en un lima muy oscuro.
const light: Colors = {
  background: '#f4f5ee',
  surfaceAlt: '#ffffff',
  border: '#c9ccb8',
  lime: '#cddc39',
  onLime: '#000000',
  limeSoft: 'rgba(205, 220, 57, 0.32)',
  accent: '#566000',
  text: '#000000',
  muted: '#565b50',
  courtLine: 'rgba(86, 96, 0, 0.2)',
  bar: 'rgba(244, 245, 238, 0.94)',
};

export type Theme = 'light' | 'dark';

export const themes: Record<Theme, Colors> = { light, dark };

// El tema que se está usando. Lo pone App.tsx y lo leen todas las pantallas.
export const ThemeContext = createContext<{ theme: Theme; toggleTheme: () => void }>({
  theme: 'dark',
  toggleTheme: () => {},
});

/** Los colores del tema que se está usando. */
export const useColors = () => themes[useContext(ThemeContext).theme];

/**
 * Los estilos de una pantalla con los colores del tema. Devuelve un hook:
 *   const useStyles = makeStyles((colors) => StyleSheet.create({ title: { color: colors.text } }));
 *   …y dentro del componente: const styles = useStyles();
 * Los estilos de los dos temas se crean una sola vez, al cargar la app.
 */
export function makeStyles<T>(create: (colors: Colors) => T) {
  const styles = { light: create(light), dark: create(dark) };
  return () => styles[useContext(ThemeContext).theme];
}

// Un color por tipo de drill para la franja de las tarjetas.
// Todos salen de la misma gama (lima, verdes y grises) para no romper la identidad negro + lima.
export const groupColors: Record<DrillGroup, string> = {
  'Warm-up': '#a0a6a6',
  Pepper: '#cddc39',
  'Ball control': '#8bc34a',
  'Serve and receive': '#e6ee9c',
  'Attack and defense': '#689f38',
  Game: '#f0f4c3',
};

// Orden en el que salen los grupos en la lista.
export const groupOrder: DrillGroup[] = ['Warm-up', 'Pepper', 'Ball control', 'Serve and receive', 'Attack and defense', 'Game'];

// Ancho máximo del contenido en una columna. En el móvil no se nota;
// en la web de escritorio evita que todo ocupe la pantalla entera.
export const MAX_WIDTH = 720;

// A partir de este ancho de ventana la lista y el detalle pasan a dos columnas.
export const WIDE = 1000;

// Ancho máximo del contenido cuando hay dos columnas.
export const MAX_WIDTH_WIDE = 1120;

export const fonts = {
  title: 'BebasNeue_400Regular',
  text: 'Inter_400Regular',
  bold: 'Inter_700Bold',
};

// Escala de tamaños de letra: la misma en todas las pantallas.
export const sizes = {
  hero: 48,
  title: 36,
  section: 28,
  body: 15,
  small: 14,
};
