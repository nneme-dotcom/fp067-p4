import { formatDate } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DrillPickerComponent } from '../../components/drill-picker/drill-picker.component';
import { PlayerPickerComponent } from '../../components/player-picker/player-picker.component';
import { StageComponent } from '../../components/stage/stage.component';
import { DrillTime, TrainingData } from '../../models/training';
import { DrillsService } from '../../services/drills.service';
import { NoticeService } from '../../services/notice.service';
import { PlayersService } from '../../services/players.service';
import { TrainingsService } from '../../services/trainings.service';
import { TimeoutError } from '../../timeout';

/** Un campo obligatorio. Si solo tiene espacios, cuenta como vacío. */
const required: ValidatorFn = (control) => (String(control.value).trim() ? null : { required: true });

/** Una fecha que existe y con un año normal: al teclear se puede quedar en el año 26. */
const validDate: ValidatorFn = (control) => {
  if (!control.value) return null; // de esto se encarga "required"
  const year = new Date(control.value).getFullYear();
  return year >= 2000 && year < 2100 ? null : { date: true };
};

const text = (...validators: ValidatorFn[]) => new FormControl('', { nonNullable: true, validators });

/** El mismo formulario sirve para crear y para editar un entrenamiento. */
@Component({
  selector: 'app-training-form',
  imports: [ReactiveFormsModule, RouterLink, DrillPickerComponent, PlayerPickerComponent, StageComponent],
  templateUrl: './training-form.component.html',
  styleUrl: './training-form.component.scss',
})
export class TrainingFormComponent {
  /** El id del entrenamiento que se edita. Si no hay, es uno nuevo. */
  readonly id = input<string>();
  /** El día que se ha elegido en el calendario (AAAA-MM-DD), para uno nuevo. */
  readonly day = input<string>();

  private readonly router = inject(Router);
  private readonly service = inject(TrainingsService);
  private readonly notices = inject(NoticeService);

  protected readonly trainingsFailed = this.service.failed;
  protected readonly drills = inject(DrillsService).drills;
  protected readonly players = inject(PlayersService).players;
  protected readonly playersFailed = inject(PlayersService).failed;

  protected readonly form = new FormGroup({
    title: text(required, Validators.maxLength(80)),
    date: text(required, validDate),
    place: text(required, Validators.maxLength(80)),
    notes: text(Validators.maxLength(500)),
  });

  /** Los drills y las convocadas no son campos de texto: cada lista va en su signal. */
  protected readonly chosen = signal<DrillTime[]>([]);
  protected readonly calledIds = signal<string[]>([]);

  protected readonly saving = signal(false);
  /** Pasa a true al intentar guardar, para enseñar lo que falta. */
  protected readonly submitted = signal(false);

  /** El entrenamiento que se edita: undefined mientras carga o si no existe. */
  protected readonly training = computed(() =>
    this.service.trainings()?.find((training) => training.id === this.id()),
  );
  protected readonly loading = computed(() => !!this.id() && this.service.trainings() === null);

  /** Lo que enseña el campo de la vista previa. Espera un momento a que se deje de teclear minutos. */
  protected readonly preview = signal<DrillTime[]>([]);
  private previewTimer?: ReturnType<typeof setTimeout>;

  /** La hora del entrenamiento, para la vista previa. */
  protected readonly startTime = signal('18:00');

  private filled = false;
  /** Lo que había al abrir el formulario. Se compara al salir, para no perder cambios sin avisar. */
  private initial = '';

  constructor() {
    effect(() => {
      const chosen = this.chosen();
      clearTimeout(this.previewTimer);
      this.previewTimer = setTimeout(() => this.preview.set(chosen), 600);
    });
    this.form.controls.date.valueChanges.subscribe((value) => this.startTime.set(value.slice(11, 16) || '18:00'));

    // Se rellena una sola vez: si Firestore manda cambios, no se borra lo que se está escribiendo
    effect(() => {
      const training = this.training();
      if (this.filled) return;

      if (!this.id()) {
        // Desde el calendario llega el día; la hora es la de siempre: martes 19:30 y el resto 18:00
        const day = this.day();
        if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
          const tuesday = new Date(day + 'T12:00').getDay() === 2;
          this.form.controls.date.setValue(`${day}T${tuesday ? '19:30' : '18:00'}`);
        }
        this.filled = true;
        this.initial = this.content();
      } else if (training) {
        this.form.setValue({
          title: training.title,
          // El formato que pide <input type="datetime-local">
          date: formatDate(training.date.toDate(), "yyyy-MM-dd'T'HH:mm", 'en-US'),
          place: training.place,
          notes: training.notes ?? '',
        });
        this.chosen.set(training.drillIds.map((id, i) => ({ id, minutes: training.drillMinutes[i] })));
        this.calledIds.set(training.calledIds);
        this.filled = true;
        this.initial = this.content();
      }
    });
  }

  private content(): string {
    return JSON.stringify([this.form.getRawValue(), untracked(this.chosen), untracked(this.calledIds)]);
  }

  /** La llama el router al salir de la página, también si se ha tocado un aviso. */
  canLeave(): boolean {
    return !this.filled || this.content() === this.initial || confirm('Leave this page? Your changes will be lost.');
  }

  /** Qué falta en los drills, o null si están bien. */
  protected readonly drillsError = computed(() => {
    if (!this.chosen().length) return 'Choose at least one drill.';
    const valid = this.chosen().every(({ minutes }) => Number.isInteger(minutes) && minutes >= 1 && minutes <= 120);
    return valid ? null : 'Each drill needs between 1 and 120 minutes.';
  });

  /** El mensaje de error de un campo, o null si está bien o aún no se ha tocado. */
  protected error(name: 'title' | 'date' | 'place' | 'notes'): string | null {
    const control = this.form.controls[name];
    if (!control.touched || !control.errors) return null;
    if (control.errors['date']) return 'Enter a valid date.';
    return control.errors['maxlength'] ? 'This text is too long.' : 'This field is required.';
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid || this.drillsError() || !this.calledIds().length) {
      this.submitted.set(true);
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const data: TrainingData = {
      title: value.title.trim(),
      date: new Date(value.date),
      place: value.place.trim(),
      notes: value.notes.trim(),
      drillIds: this.chosen().map(({ id }) => id),
      drillMinutes: this.chosen().map(({ minutes }) => minutes),
      calledIds: this.calledIds(),
    };

    this.saving.set(true);
    try {
      let id = this.id();
      if (id) {
        await this.service.update(id, data);
      } else {
        id = await this.service.create(data);
      }
      this.initial = this.content(); // ya está guardado: se puede salir sin preguntar
      this.notices.show({ kind: 'success', text: `“${data.title}” was saved.` });
      await this.router.navigate(['/trainings', id]);
    } catch (err) {
      console.error('Could not save the training:', err);
      if (err instanceof TimeoutError) {
        // Sigue pendiente: se sale del formulario para que no se guarde dos veces
        this.initial = this.content();
        this.notices.show({
          kind: 'danger',
          text: 'Firebase is not answering. Keep this page open: the training will be saved when it is back.',
        });
        await this.router.navigate(['/trainings']);
        return;
      }
      this.notices.show({
        kind: 'danger',
        text: 'The training could not be saved. Check your connection and try again.',
      });
    } finally {
      this.saving.set(false);
    }
  }
}
