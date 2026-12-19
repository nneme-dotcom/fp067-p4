import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { PushService } from '../../services/push.service';
import { PushButtonComponent } from '../push-button/push-button.component';
import { ThemeButtonComponent } from '../theme-button/theme-button.component';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, PushButtonComponent, ThemeButtonComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
})
export class HeaderComponent {
  private readonly auth = inject(AuthService);
  private readonly push = inject(PushService);
  private readonly router = inject(Router);

  protected readonly signedIn = this.auth.signedIn;
  protected readonly teamName = 'VBE Eagles Echternach';
  protected readonly slogan = '#goeagles';

  protected async signOut(): Promise<void> {
    // Primero se sale de la página: si hay cambios sin guardar, se puede cancelar
    if ((await this.router.navigate(['/drills'])) === false) return;
    await this.push.stop();
    await this.auth.signOut();
  }
}
