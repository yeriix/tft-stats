import { Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { UnitTile } from '../../components/unit-tile/unit-tile';
import { MatchDetailResponse } from '../../models/tft.models';
import { TftService } from '../../services/tft.services';
import { formatDate, formatDuration, placementClass, stripeClass, timeAgo } from '../../utils/format';

@Component({
  selector: 'app-match-detail',
  imports: [UnitTile, RouterLink],
  templateUrl: './match-detail.html',
  styleUrl: './match-detail.scss',
})
export class MatchDetail {
  private route = inject(ActivatedRoute);
  private tftService = inject(TftService);
  private location = inject(Location);

  match = signal<MatchDetailResponse | null>(null);
  loading = signal(true);
  error = signal('');

  /** The searched player, when the match was opened from a profile. */
  readonly me = computed(() => this.match()?.participants.find((p) => p.you) ?? null);

  readonly placementClass = placementClass;
  readonly stripeClass = stripeClass;
  readonly formatDate = formatDate;
  readonly formatDuration = formatDuration;
  readonly timeAgo = timeAgo;

  constructor() {
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed())
      .subscribe(([params, query]) => {
        this.load(params.get('matchId') ?? '', query.get('puuid') ?? '');
      });
  }

  goBack() {
    this.location.back();
  }

  scrollToYou() {
    document.getElementById('you-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  private load(matchId: string, puuid: string) {
    this.loading.set(true);
    this.error.set('');
    this.match.set(null);

    this.tftService.getMatch(matchId, puuid).subscribe({
      next: (match) => {
        this.match.set(match);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.detail ?? 'Unexpected error');
        this.loading.set(false);
      },
    });
  }
}