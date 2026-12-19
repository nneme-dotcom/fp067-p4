import { Component, effect, inject, untracked } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { HeaderComponent } from './components/header/header.component';
import { AuthService } from './services/auth.service';
import { DrillsService } from './services/drills.service';
import { NoticeService } from './services/notice.service';
import { PushService } from './services/push.service';

/** La página base: la cabecera, los mensajes y, debajo, la página que toca según la dirección. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, HeaderComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly notices = inject(NoticeService);

  protected readonly configured = inject(DrillsService).configured;
  protected readonly notice = this.notices.notice;

  constructor() {
    const auth = inject(AuthService);
    const push = inject(PushService);
    effect(() => {
      if (auth.signedIn()) untracked(() => push.start());
    });
  }

  protected dismiss(): void {
    this.notices.dismiss();
  }
}
