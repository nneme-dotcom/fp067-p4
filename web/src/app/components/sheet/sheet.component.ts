import { Component, computed, input } from '@angular/core';
import { Drill } from '../../models/drill';

/** La ficha del drill: objetivo, descripción, preparación, secuencia y progresiones. */
@Component({
  selector: 'app-sheet',
  templateUrl: './sheet.component.html',
  styleUrl: './sheet.component.scss',
})
export class SheetComponent {
  readonly drill = input.required<Drill>();

  protected readonly steps = computed(() => toLines(this.drill().sequence));
  protected readonly cues = computed(() => toLines(this.drill().cues));
}

/** Parte un texto en líneas y quita las vacías. */
function toLines(text = ''): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}
