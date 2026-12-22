import { Injectable, signal } from '@angular/core';

export interface RecentSearch {
  gameName: string;
  tagLine: string;
  profileIconUrl: string | null;
  tier: string | null;
  division: string | null;
}

const STORAGE_KEY = 'tft-stats:recent-searches';
const MAX_ITEMS = 6;

/** Keeps the last searched players in the browser (localStorage). */
@Injectable({ providedIn: 'root' })
export class RecentSearchesService {
  readonly items = signal<RecentSearch[]>(this.read());

  add(item: RecentSearch) {
    const next = [item, ...this.items().filter((existing) => this.key(existing) !== this.key(item))];
    this.save(next.slice(0, MAX_ITEMS));
  }

  remove(item: RecentSearch) {
    this.save(this.items().filter((existing) => this.key(existing) !== this.key(item)));
  }

  clear() {
    this.save([]);
  }

  private key(item: RecentSearch): string {
    return `${item.gameName}#${item.tagLine}`.toLowerCase();
  }

  private save(items: RecentSearch[]) {
    this.items.set(items);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Storage can be unavailable (private mode, quota): the list just lives in memory
    }
  }

  private read(): RecentSearch[] {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
      return Array.isArray(parsed)
        ? parsed
            .filter((item) => typeof item?.gameName === 'string' && typeof item?.tagLine === 'string')
            .slice(0, MAX_ITEMS)
        : [];
    } catch {
      return [];
    }
  }
}