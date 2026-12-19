import { Component, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService, NotCoachError } from '../../services/auth.service';

/** La entrada del entrenador, con correo y contraseña. La cuenta se crea en la consola de Firebase. */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  /** La página que se quería abrir. Viene en la dirección (?returnUrl=…). */
  readonly returnUrl = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected readonly working = signal(false);
  protected readonly problem = signal<string | null>(null);

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.problem.set('Enter your email and your password.');
      return;
    }

    this.working.set(true);
    this.problem.set(null);
    try {
      const { email, password } = this.form.getRawValue();
      await this.auth.signIn(email, password);
      await this.router.navigateByUrl(this.returnUrl() ?? '/trainings');
    } catch (err) {
      this.problem.set(this.explain(err));
    } finally {
      this.working.set(false);
    }
  }

  private explain(err: unknown): string {
    if (err instanceof NotCoachError) return 'This account is not a coach account.';
    const code = (err as { code?: string }).code;
    if (code === 'auth/network-request-failed') return 'There is no connection. Try again.';
    if (code === 'auth/too-many-requests') return 'Too many attempts. Wait a few minutes and try again.';
    // Firebase no dice si falla el correo o la contraseña, y nosotros tampoco
    if (code?.startsWith('auth/')) return 'The email or the password is not correct.';
    return 'Could not sign in. Try again.';
  }
}
