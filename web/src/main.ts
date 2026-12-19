import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { createAppConfig } from './app/app.config';
import { findEmulator } from './app/emulator';
import { applyTheme } from './app/services/theme.service';

// El tema se pone antes que nada, para que la página no cambie de color al arrancar
applyTheme();

// Primero se decide de dónde salen los datos y luego arranca la app
findEmulator()
  .then((usesEmulator) => bootstrapApplication(App, createAppConfig(usesEmulator)))
  .catch((err) => console.error(err));
