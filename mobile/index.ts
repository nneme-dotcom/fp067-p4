import { registerRootComponent } from 'expo';

// Al importar App se registra también la función que recibe los avisos con la app cerrada
// (setBackgroundMessageHandler). Tiene que ocurrir antes de registerRootComponent.
import App from './App';

// Registra App como componente principal.
registerRootComponent(App);
