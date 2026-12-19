import { Component, computed, inject } from '@angular/core';
import { PushService } from '../../services/push.service';

/** El botón que activa los avisos push en este navegador. */
@Component({
  selector: 'app-push-button',
  templateUrl: './push-button.component.html',
})
export class PushButtonComponent {
  private readonly push = inject(PushService);

  protected readonly isOn = computed(() => this.push.status() === 'on');
  protected readonly working = computed(() => this.push.status() === 'working');
  /** Al abrir la app, el botón espera a saber si este navegador admite avisos y si está todo listo. */
  protected readonly disabled = computed(() => this.working() || this.push.status() === 'checking');

  protected enable(): void {
    this.push.enable();
  }
}
