import { EnvironmentInjector, Injectable, inject, runInInjectionContext, signal } from '@angular/core';
import { Auth, signInWithEmailAndPassword, signOut } from '@angular/fire/auth';
import { Firestore, doc, getDoc } from '@angular/fire/firestore';

/** La cuenta existe, pero no es de un entrenador. */
export class NotCoachError extends Error {}

/** La sesión del entrenador. Es la única persona que inicia sesión: las jugadoras no tienen cuenta. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly auth = inject(Auth);
  private readonly firestore = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);

  /** True si hay un entrenador con la sesión iniciada. */
  readonly signedIn = signal(false);

  /** Se cumple cuando ya se sabe si había una sesión guardada de otro día. */
  readonly ready = this.restore();

  async signIn(email: string, password: string): Promise<void> {
    const { user } = await this.run(() => signInWithEmailAndPassword(this.auth, email, password));
    if (!(await this.isCoach(user.uid))) {
      await this.signOut();
      throw new NotCoachError();
    }
    this.signedIn.set(true);
  }

  async signOut(): Promise<void> {
    await this.run(() => signOut(this.auth));
    this.signedIn.set(false);
  }

  private async restore(): Promise<void> {
    try {
      await this.auth.authStateReady();
      const user = this.auth.currentUser;
      this.signedIn.set(!!user && (await this.isCoach(user.uid)));
    } catch (err) {
      // Sin conexión no se puede comprobar: se pide iniciar sesión otra vez
      console.error('Could not restore the session:', err);
    }
  }

  /** Es entrenador quien tiene un documento con su uid en `coaches`. Las reglas comprueban lo mismo. */
  private async isCoach(uid: string): Promise<boolean> {
    const coach = await this.run(() => getDoc(doc(this.firestore, 'coaches', uid)));
    return coach.exists();
  }

  /** AngularFire pide llamar a Firebase dentro del contexto de inyección de Angular. */
  private run<T>(call: () => T): T {
    return runInInjectionContext(this.injector, call);
  }
}
