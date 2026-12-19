import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Lo que sale en los entrenamientos cuando el emulador de Firebase no está en marcha. */
@Component({
  selector: 'app-no-emulator',
  imports: [RouterLink],
  templateUrl: './no-emulator.component.html',
})
export class NoEmulatorComponent {}
