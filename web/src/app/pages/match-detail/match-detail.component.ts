import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ResponsesComponent } from '../../components/responses/responses.component';
import { matchDate, matchName } from '../../models/match';
import { MatchesService } from '../../services/matches.service';

/** Un partido: sus datos y quién va. */
@Component({
  selector: 'app-match-detail',
  imports: [DatePipe, RouterLink, ResponsesComponent],
  templateUrl: './match-detail.component.html',
  styleUrl: '../training-detail/training-detail.component.scss',
})
export class MatchDetailComponent {
  /** El id del partido, que viene en la dirección. */
  readonly id = input.required<string>();

  private readonly service = inject(MatchesService);

  protected readonly matches = this.service.matches;
  protected readonly failed = this.service.failed;
  protected readonly match = computed(() => this.matches()?.find((m) => m.id === this.id()));

  protected readonly name = matchName;
  protected readonly date = matchDate;
}
