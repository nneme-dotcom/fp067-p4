import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { USES_EMULATOR } from './emulator';
import { CourtComponent } from './pages/court/court.component';
import { LibraryComponent } from './pages/library/library.component';
import { NoEmulatorComponent } from './pages/no-emulator/no-emulator.component';
import { TrainingDetailComponent } from './pages/training-detail/training-detail.component';
import { TrainingFormComponent } from './pages/training-form/training-form.component';
import { TrainingsComponent } from './pages/trainings/trainings.component';

/** El formulario pregunta antes de salir si hay cambios sin guardar. */
const askBeforeLeaving = (form: TrainingFormComponent) => form.canLeave();

const TEAM = 'VBE Eagles Echternach';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'drills' },
  { path: 'drills', component: LibraryComponent, title: `Drills · ${TEAM}` },
  {
    path: 'trainings',
    // Estas páginas solo existen si el emulador está en marcha…
    canMatch: [() => inject(USES_EMULATOR)],
    children: [
      { path: '', component: TrainingsComponent, title: `Trainings · ${TEAM}` },
      { path: 'new', component: TrainingFormComponent, title: `New training · ${TEAM}`, canDeactivate: [askBeforeLeaving] },
      // Esta es la página que se abre al tocar un aviso
      { path: ':id', component: TrainingDetailComponent, title: `Training · ${TEAM}` },
      { path: ':id/edit', component: TrainingFormComponent, title: `Edit training · ${TEAM}`, canDeactivate: [askBeforeLeaving] },
      { path: ':id/court', component: CourtComponent, title: `Court view · ${TEAM}` },
    ],
  },
  {
    // …y si no lo está, cualquier dirección de entrenamientos explica qué hace falta
    path: 'trainings',
    title: `Trainings · ${TEAM}`,
    children: [{ path: '**', component: NoEmulatorComponent }],
  },
  { path: '**', redirectTo: 'drills' },
];
