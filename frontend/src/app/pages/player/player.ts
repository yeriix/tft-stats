import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { UnitTile } from '../../components/unit-tile/unit-tile';
import { GameMode, Insights, MatchSummary, PlayerProfile, Stats } from '../../models/tft.models';
import { TftService } from '../../services/tft.services';
import { Title } from '@angular/platform-browser';
import { RecentSearchesService } from '../../services/recent-searches.service';
import {
  dotClass,
  placementClass,
  rankLabel,
  regaliaUrl,
  stripeClass,
  tierClass,
  timeAgo,
} from '../../utils/format';

@Component({
  selector: 'app-player',
  imports: [RouterLink, UnitTile],
  templateUrl: './player.html',
  styleUrl: './player.scss',
})
export class Player {
  private route = inject(ActivatedRoute);
  private tftService = inject(TftService);
  private title = inject(Title);
  private recent = inject(RecentSearchesService);

  readonly modes: { value: GameMode; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'ranked', label: 'Ranked' },
    { value: 'normal', label: 'Normal' },
    { value: 'hyper-roll', label: 'Hyper Roll' },
    { value: 'double-up', label: 'Double Up' },
  ];

  profile = signal<PlayerProfile | null>(null);
  stats = signal<Stats | null>(null);
  insights = signal<Insights | null>(null);
  matches = signal<MatchSummary[]>([]);
  hasMore = signal(false);
  mode = signal<GameMode>('all');
  page = signal(0);
  iconFailed = signal(false);

  loading = signal(true);
  loadingMatches = signal(false);
  error = signal('');

  /** One row per placement (1st to 8th) with the bar width and percentage. */
  readonly distribution = computed(() => {
    const insights = this.insights();
    if (!insights) return [];
    const max = Math.max(...insights.distribution, 1);
    const total = insights.distribution.reduce((sum, count) => sum + count, 0);
    return insights.distribution.map((count, index) => ({
      place: index + 1,
      count,
      width: (count / max) * 100,
      percent: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    }));
  });

  readonly hasGames = computed(() => this.distribution().some((row) => row.count > 0));

  /** Coordinates of the placement trend chart (1st place at the top). */
  readonly trend = computed(() => {
    const values = this.insights()?.trend ?? [];
    if (values.length < 2) return null;

    const width = 600;
    const height = 150;
    const padX = 16;
    const padY = 16;
    const step = (width - padX * 2) / (values.length - 1);
    const y = (placement: number) => padY + ((placement - 1) / 7) * (height - padY * 2);
    const dots = values.map((placement, index) => ({ x: padX + index * step, y: y(placement), placement }));
    const average = values.reduce((sum, placement) => sum + placement, 0) / values.length;

    return {
      width,
      height,
      count: values.length,
      line: dots.map((dot) => `${dot.x},${dot.y}`).join(' '),
      dots,
      top4Y: y(4.5),
      averageY: y(average),
    };
  });

  readonly rankLabel = rankLabel;
  readonly tierClass = tierClass;
  readonly regaliaUrl = regaliaUrl;
  readonly placementClass = placementClass;
  readonly dotClass = dotClass;
  readonly stripeClass = stripeClass;
  readonly timeAgo = timeAgo;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.loadProfile(params.get('gameName') ?? '', params.get('tagLine') ?? '');
    });
  }

  setMode(mode: GameMode) {
    if (mode === this.mode() || this.loadingMatches()) return;
    this.mode.set(mode);
    this.loadMatches();
  }

  loadMore() {
    if (this.loadingMatches()) return;
    const previous = this.page();
    this.page.set(previous + 1);
    this.loadMatches(() => this.page.set(previous));
  }

  private loadProfile(gameName: string, tagLine: string) {
    this.loading.set(true);
    this.error.set('');
    this.profile.set(null);
    this.stats.set(null);
    this.insights.set(null);
    this.matches.set([]);
    this.hasMore.set(false);
    this.mode.set('all');
    this.page.set(0);
    this.iconFailed.set(false);

    this.tftService.getProfile(gameName, tagLine).subscribe({
        next: (profile) => {
        this.profile.set(profile);
        this.loading.set(false);
        this.title.setTitle(`${profile.gameName}#${profile.tagLine} - TFT Stats`);
        this.recent.add({
          gameName: profile.gameName,
          tagLine: profile.tagLine,
          profileIconUrl: profile.profileIconUrl,
          tier: profile.ranked?.tier ?? null,
          division: profile.ranked?.division ?? null,
        });
        this.loadMatches();
      },
      error: (err) => {
        this.error.set(err.error?.detail ?? 'Unexpected error');
        this.loading.set(false);
      },
    });
  }

  private loadMatches(onError?: () => void) {
    const profile = this.profile();
    if (!profile) return;

    this.error.set('');
    this.loadingMatches.set(true);

    this.tftService.getMatches(profile.puuid, this.mode(), this.page()).subscribe({
      next: (result) => {
        this.stats.set(result.stats);
        this.insights.set(result.insights);
        this.matches.set(result.matches);
        this.hasMore.set(result.hasMore);
        this.loadingMatches.set(false);
      },
      error: (err) => {
        onError?.();
        this.error.set(err.error?.detail ?? 'Unexpected error');
        this.loadingMatches.set(false);
      },
    });
  }
}