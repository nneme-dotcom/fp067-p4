import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { DrillTime } from '../../models/training';

/**
 * El campo del simulador del stage, con los drills de un entrenamiento.
 * La página está en public/stage/ y lee los drills de la dirección (ver stage/training.js).
 * Al elegir otro drill en la lista de la derecha, cambia la animación en el mismo campo.
 */
@Component({
  selector: 'app-stage',
  template: `
    @if (drills().length) {
      <iframe class="stage" [src]="url()" [title]="label()" loading="lazy" allow="autoplay"></iframe>
    } @else {
      <p class="empty">Add drills to see them on the court.</p>
    }
  `,
  styles: `
    .stage {
      display: block;
      width: 100%;
      height: min(78vh, 720px);
      min-height: 480px;
      border: 1px solid var(--eagles-line);
      border-radius: var(--eagles-radius);
      background: #e9eef3;
    }
    .empty {
      margin: 0;
      padding: 2rem 1rem;
      text-align: center;
      color: var(--eagles-text-soft);
    }
  `,
})
export class StageComponent {
  /** Los drills en orden, con sus minutos. */
  readonly drills = input.required<DrillTime[]>();
  /** La hora de inicio (HH:mm), para que cada drill diga a qué hora empieza. */
  readonly start = input('18:00');
  readonly label = input('Training on the court');

  private readonly sanitizer = inject(DomSanitizer);

  /** La dirección es siempre la de nuestra página: solo cambian los drills y la hora. */
  protected readonly url = computed(() => {
    const drills = this.drills()
      .map(({ id, minutes }) => `${encodeURIComponent(id)}:${minutes}`)
      .join(',');
    const start = encodeURIComponent(this.start());
    return this.sanitizer.bypassSecurityTrustResourceUrl(`stage/index.html?drills=${drills}&start=${start}`);
  });
}
