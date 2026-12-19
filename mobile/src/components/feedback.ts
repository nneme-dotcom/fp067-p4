// Respuesta visual de los botones y tarjetas al pulsarlos, al pasar el ratón (web)
// y cuando tienen el foco del teclado (web). Se usa en el `style` de los Pressable:
//   <Pressable style={(state) => [styles.card, feedback(state)]}>
import { PressableStateCallbackType, StyleProp, ViewStyle } from 'react-native';

// Se ve tanto sobre negro como sobre claro.
const FOCUS_COLOR = '#7c8a00';

// En la web, react-native-web también nos dice si el ratón está encima (hovered)
// y si tiene el foco (focused). En el móvil esos dos valores no llegan y se quedan en false.
type State = PressableStateCallbackType & { hovered?: boolean; focused?: boolean };

export function feedback(state: PressableStateCallbackType): StyleProp<ViewStyle> {
  const { pressed, hovered, focused } = state as State;
  return [
    hovered && { opacity: 0.9 },
    pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] },
    focused && { outlineColor: FOCUS_COLOR, outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 },
  ];
}
