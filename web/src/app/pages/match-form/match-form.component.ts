import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PlayerPickerComponent } from '../../components/player-picker/player-picker.component';
import { MatchesService } from '../../services/matches.service';
import { NoticeService } from '../../services/notice.service';
import { PlayersService } from '../../services/players.service';

/** El mismo formulario sirve para crear y para editar un partido, y para convocar a las jugadoras. */
@Component({
  selector: 'app-match-form',
  imports: [ReactiveFormsModule, RouterLink, PlayerPickerComponent],
  templateUrl: './match-form.component.html',
  styleUrl: '../training-form/training-form.component.scss',
})
export class MatchFormComponent {
  /** El id del partido que se edita. Si no hay, es uno nuevo. */
  readonly id = input<string>();

  private readonly router = inject(Router);
  private readonly service = inject(MatchesService);
  private readonly notices = inject(NoticeService);

  protected readonly matchesFailed = this.service.failed;
  protected readonly players = inject(PlayersService).players;
  protected readonly playersFailed = inject(PlayersService).failed;

  protected readonly form = new FormGroup({
    opponent: new FormControl('', {
      nonNullable: true,
      // El patrón pide al menos una letra: solo espacios no vale
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(80)],
    }),
    date: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^20\d\d-\d\d-\d\d$/)],
    }),
    time: new FormControl('', { nonNullable: true }),
    side: new FormControl('home', { nonNullable: true }),
    place: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(80)] }),
  });

  /** Puede ir vacía: el partido se apunta en el calendario y se convoca más adelante. */
  protected readonly calledIds = signal<string[]>([]);

  protected readonly saving = signal(false);
  /** Pasa a true al intentar guardar, para enseñar lo que falta. */
  protected readonly submitted = signal(false);

  /** El partido que se edita: undefined mientras carga o si no existe. */
  protected readonly match = computed(() => this.service.matches()?.find((match) => match.id === this.id()));
  protected readonly loading = computed(() => !!this.id() && this.service.matches() === null);

  private filled = false;
  /** Lo que había al abrir el formulario. Se compara al salir, para no perder cambios sin avisar. */
  private initial = '';

  constructor() {
    // Se rellena una sola vez: si Firestore manda cambios, no se borra lo que se está escribiendo
    effect(() => {
      const match = this.match();
      if (this.filled || (this.id() && !match)) return;

      if (match) {
        this.form.setValue({
          opponent: match.opponent,
          date: match.date,
          time: match.time ?? '',
          side: match.home ? 'home' : 'away',
          place: match.place ?? '',
        });
        this.calledIds.set(match.calledIds);
      }
      this.filled = true;
      this.initial = this.content();
    });
  }

  private content(): string {
    return JSON.stringify([this.form.getRawValue(), untracked(this.calledIds)]);
  }

  /** La llama el router al salir de la página, también si se ha tocado un aviso. */
  canLeave(): boolean {
    return !this.filled || this.content() === this.initial || confirm('Leave this page? Your changes will be lost.');
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) return;

    const { side, opponent, place, ...rest } = this.form.getRawValue();
    const data = {
      ...rest,
      opponent: opponent.trim(),
      place: place.trim(),
      home: side === 'home',
      calledIds: this.calledIds(),
    };
    await this.change(async () => {
      const id = await this.service.save(this.id(), data);
      return ['/matches', id];
    }, 'The match was saved.');
  }

  protected async remove(): Promise<void> {
    const id = this.id();
    if (!id || !confirm('Delete this match?')) return;
    await this.change(async () => {
      await this.service.remove(id);
      return ['/calendar'];
    }, 'The match was deleted.');
  }

  /** Guarda o borra, dice cómo ha ido y abre la página que toca. Si falla, el formulario sigue abierto. */
  private async change(action: () => Promise<string[]>, done: string): Promise<void> {
    this.saving.set(true);
    try {
      const page = await action();
      this.initial = this.content(); // ya está guardado: se puede salir sin preguntar
      this.notices.show({ kind: 'success', text: done });
      await this.router.navigate(page);
    } catch (err) {
      console.error('Could not change the match:', err);
      this.notices.show({ kind: 'danger', text: 'The change could not be saved. Check your connection and try again.' });
    } finally {
      this.saving.set(false);
    }
  }
}
