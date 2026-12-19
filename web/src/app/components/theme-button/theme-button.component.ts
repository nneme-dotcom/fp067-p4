import { Component, computed, inject } from '@angular/core';
import { ThemeService } from '../../services/theme.service';

/** El botón que cambia entre el tema claro y el oscuro. */
@Component({
  selector: 'app-theme-button',
  template: `
    <button type="button" class="btn btn-outline-eagles btn-touch" [attr.aria-label]="label()" [title]="label()" (click)="toggle()">
      <i class="bi" [class.bi-sun]="isDark()" [class.bi-moon-stars]="!isDark()" aria-hidden="true"></i>
    </button>
  `,
})
export class ThemeButtonComponent {
  private readonly service = inject(ThemeService);

  protected readonly isDark = computed(() => this.service.theme() === 'dark');
  protected readonly label = computed(() => (this.isDark() ? 'Use light theme' : 'Use dark theme'));

  protected toggle(): void {
    this.service.toggle();
  }
}
