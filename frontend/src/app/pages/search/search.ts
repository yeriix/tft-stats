import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SearchBox } from '../../components/search-box/search-box';
import { RecentSearch, RecentSearchesService } from '../../services/recent-searches.service';
import { rankLabel, regaliaUrl, tierClass } from '../../utils/format';

@Component({
  selector: 'app-search',
  imports: [SearchBox, RouterLink],
  templateUrl: './search.html',
  styleUrl: './search.scss',
})
export class Search {
  readonly recent = inject(RecentSearchesService);
  readonly regaliaUrl = regaliaUrl;
  readonly tierClass = tierClass;

  rankText(item: RecentSearch): string {
    return item.tier
      ? rankLabel({ tier: item.tier, division: item.division ?? '', leaguePoints: 0 })
      : 'Unranked';
  }
}