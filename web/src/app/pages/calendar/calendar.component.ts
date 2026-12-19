import { formatDate } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Match } from '../../models/match';
import { MatchesService } from '../../services/matches.service';
import { NoticeService } from '../../services/notice.service';

/** El calendario de competición: los partidos por mes y el formulario para añadirlos o cambiarlos. */
@Component({
  selector: 'app-calendar',
  imports: [ReactiveFormsModule],
  templateUrl: './calendar.component.html',
  styleUrl: './calendar.component.scss',
})
export class CalendarComponent {
  private readonly service = inject(MatchesService);
  private readonly notices = inject(NoticeService);

  protected readonly matches = this.service.matches;
  protected readonly failed = this.service.failed;

  /** Los partidos agrupados por mes. Ya vienen ordenados por fecha. */
  protected readonly months = computed(() => {
    const months: { name: string; matches: Match[] }[] = [];
    for (const match of this.matches() ?? []) {
      const name = this.format(match, 'MMMM y');
      if (months.at(-1)?.name !== name) months.push({ name, matches: [] });
      months.at(-1)!.matches.push(match);
    }
    return months;
  });

  /** El formulario: cerrado (null), con un partido nuevo ('new') o con el id del que se cambia. */
  protected readonly editing = signal<string | null>(null);
  protected readonly saving = signal(false);
  /** Pasa a true al intentar guardar, para enseñar lo que falta. */
  protected readonly submitted = signal(false);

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

  protected format(match: Match, format: string): string {
    return formatDate(`${match.date}T${match.time ?? '12:00'}`, format, 'en-US');
  }

  /** Abre el formulario, con los datos del partido o vacío. */
  protected open(match?: Match): void {
    this.form.reset({
      opponent: match?.opponent ?? '',
      date: match?.date ?? '',
      time: match?.time ?? '',
      side: match && !match.home ? 'away' : 'home',
      place: match?.place ?? '',
    });
    this.submitted.set(false);
    this.editing.set(match?.id ?? 'new');
    scrollTo({ top: 0 }); // el formulario sale encima de la lista
  }

  protected close(): void {
    this.editing.set(null);
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) return;

    const { side, opponent, place, ...rest } = this.form.getRawValue();
    const id = this.editing() === 'new' ? null : this.editing();
    const data = { ...rest, opponent: opponent.trim(), place: place.trim(), home: side === 'home' };
    await this.change(() => this.service.save(id, data), 'The match was saved.');
  }

  protected async remove(): Promise<void> {
    const id = this.editing();
    if (!id || !confirm('Delete this match?')) return;
    await this.change(() => this.service.remove(id), 'The match was deleted.');
  }

  /** Guarda o borra, y dice cómo ha ido. Si falla, el formulario sigue abierto. */
  private async change(action: () => Promise<void>, done: string): Promise<void> {
    this.saving.set(true);
    try {
      await action();
      this.notices.show({ kind: 'success', text: done });
      this.close();
    } catch (err) {
      console.error('Could not change the match:', err);
      this.notices.show({ kind: 'danger', text: 'The change could not be saved. Check your connection and try again.' });
    } finally {
      this.saving.set(false);
    }
  }
}
