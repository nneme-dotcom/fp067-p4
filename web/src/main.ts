import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { createAppConfig } from './app/app.config';
import { findEmulator } from './app/emulator';

// Primero se decide de dónde salen los datos y luego arranca la app
findEmulator()
  .then((usesEmulator) => bootstrapApplication(App, createAppConfig(usesEmulator)))
  .catch((err) => console.error(err));
