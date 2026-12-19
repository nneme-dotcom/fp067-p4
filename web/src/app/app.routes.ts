import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { CalendarComponent } from './pages/calendar/calendar.component';
import { CourtComponent } from './pages/court/court.component';
import { LibraryComponent } from './pages/library/library.component';
import { LoginComponent } from './pages/login/login.component';
import { TrainingDetailComponent } from './pages/training-detail/training-detail.component';
import { TrainingFormComponent } from './pages/training-form/training-form.component';
import { TrainingsComponent } from './pages/trainings/trainings.component';
import { AuthService } from './services/auth.service';

/** Solo entra el entrenador. Si no ha iniciado sesión, va al login y luego vuelve a la página que pedía. */
const coachOnly: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  return auth.signedIn() || router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** El formulario pregunta antes de salir si hay cambios sin guardar. */
const askBeforeLeaving = (form: TrainingFormComponent) => form.canLeave();

const TEAM = 'VBE Eagles Echternach';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'drills' },
  { path: 'drills', component: LibraryComponent, title: `Drills · ${TEAM}` },
  {
    path: 'trainings',
    canActivate: [coachOnly],
    children: [
      { path: '', component: TrainingsComponent, title: `Trainings · ${TEAM}` },
      { path: 'new', component: TrainingFormComponent, title: `New training · ${TEAM}`, canDeactivate: [askBeforeLeaving] },
      // Esta es la página que se abre al tocar un aviso
      { path: ':id', component: TrainingDetailComponent, title: `Training · ${TEAM}` },
      { path: ':id/edit', component: TrainingFormComponent, title: `Edit training · ${TEAM}`, canDeactivate: [askBeforeLeaving] },
      { path: ':id/court', component: CourtComponent, title: `Court view · ${TEAM}` },
    ],
  },
  { path: 'calendar', component: CalendarComponent, title: `Calendar · ${TEAM}`, canActivate: [coachOnly] },
  { path: 'login', component: LoginComponent, title: `Sign in · ${TEAM}` },
  { path: '**', redirectTo: 'drills' },
];
