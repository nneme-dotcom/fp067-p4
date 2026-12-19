import { Component, computed, input, model } from '@angular/core';
import { Player } from '../../models/player';

/** Elegir las jugadoras convocadas. */
@Component({
  selector: 'app-player-picker',
  templateUrl: './player-picker.component.html',
  styleUrl: './player-picker.component.scss',
})
export class PlayerPickerComponent {
  readonly players = input.required<Player[]>();

  /** Los ids de las convocadas. Va y viene del formulario: [(calledIds)]. */
  readonly calledIds = model.required<string[]>();

  protected readonly allCalled = computed(() =>
    this.players().every((player) => this.calledIds().includes(player.id)),
  );

  protected toggle(id: string): void {
    this.calledIds.update((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  }

  /** Convoca a todas o, si ya lo estaban, a ninguna. */
  protected toggleAll(): void {
    this.calledIds.set(this.allCalled() ? [] : this.players().map((player) => player.id));
  }
}
