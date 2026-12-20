import { DatePipe, NgTemplateOutlet, formatDate } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { addDays, mondayOf, toDate, toDay } from '../../days';
import { matchDate, matchName } from '../../models/match';
import { MatchesService } from '../../services/matches.service';
import { TrainingsService } from '../../services/trainings.service';

/** Un entrenamiento o un partido, con lo que se enseña en el calendario. */
interface CalendarEvent {
  kind: 'training' | 'match';
  page: string[];
  day: string;
  time: string;
  /** La hora en formato de 24, para ordenar los del mismo día. */
  order: string;
  title: string;
  place: string;
  called: number;
}

/** El calendario del equipo: los entrenamientos y los partidos, por semanas o por meses. */
@Component({
  selector: 'app-calendar',
  imports: [DatePipe, NgTemplateOutlet, RouterLink],
  templateUrl: './calendar.component.html',
  styleUrl: './calendar.component.scss',
})
export class CalendarComponent {
  /** La vista y el día van en la dirección: así «atrás» vuelve a lo que se estaba mirando. */
  readonly view = input<string>();
  readonly date = input<string>();

  private readonly router = inject(Router);
  private readonly trainingsService = inject(TrainingsService);
  private readonly matchesService = inject(MatchesService);

  protected readonly loading = computed(() => !this.trainingsService.trainings() || !this.matchesService.matches());
  protected readonly failed = computed(() => this.trainingsService.failed() || this.matchesService.failed());

  protected readonly today = toDay(new Date());
  protected readonly isWeek = computed(() => this.view() === 'week');

  /** Todo lo que hay en el calendario, por fecha y hora. */
  private readonly events = computed(() => {
    const trainings = (this.trainingsService.trainings() ?? []).map((training): CalendarEvent => {
      const date = training.date.toDate();
      return {
        kind: 'training',
        page: ['/trainings', training.id],
        day: toDay(date),
        time: formatDate(date, 'h:mm a', 'en-US'),
        order: formatDate(date, 'HH:mm', 'en-US'),
        title: training.title,
        place: training.place,
        called: training.calledIds.length,
      };
    });
    const matches = (this.matchesService.matches() ?? []).map((match): CalendarEvent => ({
      kind: 'match',
      page: ['/matches', match.id],
      day: match.date,
      time: match.time ? formatDate(matchDate(match), 'h:mm a', 'en-US') : 'Time to be confirmed',
      order: match.time ?? '',
      title: matchName(match),
      place: match.place ?? (match.home ? 'Home' : 'Away'),
      called: match.calledIds.length,
    }));
    return [...trainings, ...matches].sort((a, b) => (a.day + a.order).localeCompare(b.day + b.order));
  });

  /** El día que se está mirando. Al entrar, el del próximo entrenamiento o partido. */
  protected readonly shown = computed(() => {
    const date = this.date() ?? '';
    if (/^\d{4}-\d\d-\d\d$/.test(date) && !isNaN(toDate(date).getTime())) return date;
    return this.events().find((event) => event.day >= this.today)?.day ?? this.today;
  });

  /** Los días de la cuadrícula: la semana, o las semanas completas que toca el mes. */
  protected readonly days = computed(() => {
    const shown = this.shown();
    const month = shown.slice(0, 7);
    let day = mondayOf(this.isWeek() ? shown : `${month}-01`);
    const days: { day: string; date: Date; outside: boolean; events: CalendarEvent[] }[] = [];

    do {
      for (let i = 0; i < 7; i++) {
        days.push({
          day,
          date: toDate(day),
          // Los días de los meses de al lado salen más suaves
          outside: !this.isWeek() && !day.startsWith(month),
          events: this.events().filter((event) => event.day === day),
        });
        day = addDays(day, 1);
      }
    } while (!this.isWeek() && day.startsWith(month));
    return days;
  });

  /** Los días del mes que tienen algo: es la lista que sale debajo en el móvil. */
  protected readonly agenda = computed(() => this.days().filter((item) => !item.outside && item.events.length));

  protected readonly title = computed(() => {
    if (!this.isWeek()) return formatDate(toDate(this.shown()), 'MMMM y', 'en-US');
    const days = this.days();
    return `${formatDate(days[0].date, 'MMM d', 'en-US')} – ${formatDate(days[6].date, 'MMM d, y', 'en-US')}`;
  });

  /** Pasa a la semana o al mes anterior (-1) o siguiente (+1). */
  protected move(step: -1 | 1): void {
    const date = toDate(this.shown());
    this.show(
      this.isWeek()
        ? addDays(this.shown(), step * 7)
        : toDay(new Date(date.getFullYear(), date.getMonth() + step, 1, 12)),
    );
  }

  protected show(date: string, view = this.isWeek() ? 'week' : 'month'): void {
    this.router.navigate([], { queryParams: { view, date }, replaceUrl: true });
  }
}
