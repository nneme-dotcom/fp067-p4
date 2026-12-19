import { Component, input, output, signal } from '@angular/core';
import { Drill } from '../../models/drill';
import { AnimationComponent } from '../animation/animation.component';
import { MediaComponent } from '../media/media.component';
import { SheetComponent } from '../sheet/sheet.component';

/** La página de un drill: animación, vídeo y ficha. */
@Component({
  selector: 'app-detail',
  imports: [AnimationComponent, MediaComponent, SheetComponent],
  templateUrl: './detail.component.html',
  styleUrl: './detail.component.scss',
})
export class DetailComponent {
  readonly drill = input.required<Drill>();
  readonly closed = output<void>();

  /** La imagen que no se ha podido cargar, para no enseñar el icono de imagen rota. */
  protected readonly brokenImage = signal<string | null>(null);
}
