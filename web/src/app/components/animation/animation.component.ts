import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

/** Enseña la animación 3D de un drill dentro de la página. */
@Component({
  selector: 'app-animation',
  templateUrl: './animation.component.html',
  styleUrl: './animation.component.scss',
  host: { '[class.compact]': 'compact()' },
})
export class AnimationComponent {
  private readonly sanitizer = inject(DomSanitizer);

  /** La dirección de la animación. Viene de nuestra base de datos. */
  readonly src = input.required<string>();
  /** Describe la animación para los lectores de pantalla. */
  readonly label = input('3D animation');
  /** True para enseñarla pequeña, llenando su hueco (en la vista de pista). */
  readonly compact = input(false);

  /** Angular no se fía de las direcciones de un iframe, así que marcamos esta como segura. */
  protected readonly safeSrc = computed(() => {
    // En modo compacto la animación oculta su título y encoge sus botones
    const src = this.compact() ? this.src() + (this.src().includes('?') ? '&' : '?') + 'compact' : this.src();
    return this.sanitizer.bypassSecurityTrustResourceUrl(src);
  });
}
