import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

@Component({
  selector: 'app-search-box',
  imports: [FormsModule],
  templateUrl: './search-box.html',
  styleUrl: './search-box.scss',
})
export class SearchBox {
  private router = inject(Router);

  compact = input(false);
  riotId = '';
  error = signal('');

  search() {
    const value = this.riotId.trim();
    const hash = value.lastIndexOf('#');

    if (hash < 1 || hash === value.length - 1) {
      this.error.set('Enter a Riot ID like Name#TAG');
      return;
    }

    this.error.set('');
    this.router.navigate([
      '/player',
      value.slice(0, hash).trim(),
      value.slice(hash + 1).trim(),
    ]);
  }
}