// Colores, fuentes y tamaños de la app (los colores son los mismos del P2, ver styles.scss del P2).
import { DrillGroup } from './models/drill';

export const colors = {
  background: '#000000',
  surfaceAlt: '#1b1d1d',
  border: '#2c3030',
  lime: '#cddc39',
  limeSoft: 'rgba(205, 220, 57, 0.14)',
  onLime: '#000000',
  text: '#ffffff',
  muted: '#a0a6a6',
};

// Un color por tipo de drill para la franja de las tarjetas.
// Todos salen de la misma gama (lima, verdes y grises) para no romper la identidad negro + lima.
export const groupColors: Record<DrillGroup, string> = {
  Pepper: '#cddc39',
  'Ball control': '#8bc34a',
  'Serve and receive': '#e6ee9c',
  'Attack and defense': '#689f38',
  Game: '#f0f4c3',
};

// Orden en el que salen los grupos en la lista.
export const groupOrder: DrillGroup[] = ['Pepper', 'Ball control', 'Serve and receive', 'Attack and defense', 'Game'];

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
