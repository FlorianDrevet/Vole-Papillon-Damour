import {Component, Input} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';

@Component({
  selector: 'app-catalog-support-selector',
  standalone: true,
  template: `
    <div class="support-selector" role="group" aria-label="Support recherché">
      @for (option of options; track option.value) {
        <button type="button" [attr.aria-pressed]="support === option.value"
          (click)="select(option.value)">{{ option.label }}</button>
      }
    </div>
  `,
  styles: [`
    /* Masqué pendant la refonte du sélecteur de supports. */
    :host { display: none; }
    .support-selector { display: flex; flex-wrap: wrap; gap: .5rem; margin-block: .75rem; }
    button { border: 1px solid currentColor; border-radius: 2rem; background: transparent; color: inherit;
      padding: .45rem .9rem; cursor: pointer; font: inherit; }
    button[aria-pressed="true"] { background: #43366b; color: white; border-color: #43366b; }
    button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
  `],
  imports: [],
})
export class CatalogSupportSelectorComponent {
  @Input() query = '';
  @Input() support = '0';
  readonly options = [{value: '0', label: 'Livres'}, {value: '1', label: 'DVD'}, {value: '2', label: 'Vinyles'}];

  constructor(private readonly router: Router, private readonly route: ActivatedRoute) {}

  select(value: string): void {
    if (value === this.support) return;
    void this.router.navigate(['/recherche'], {queryParams: {
      q: this.query.trim() || null,
      support: value === '0' ? null : value,
      includeExhausted: this.route.snapshot.queryParamMap.get('includeExhausted') || null,
    }});
  }
}
