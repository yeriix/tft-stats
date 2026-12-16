import { Component } from '@angular/core';
import { SearchBox } from '../../components/search-box/search-box';

@Component({
  selector: 'app-search',
  imports: [SearchBox],
  templateUrl: './search.html',
  styleUrl: './search.scss',
})
export class Search {}