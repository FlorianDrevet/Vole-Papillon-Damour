import {CommonModule} from '@angular/common';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {MatDialog} from '@angular/material/dialog';
import {provideRouter, RouterLink} from '@angular/router';

import {PillButtonComponent} from '../../../../shared/components/pill-button/pill-button.component';
import {liveLoto} from '../tableau/loto-test-data';
import {BingoEventComponent} from './bingo-event.component';

describe('BingoEventComponent', () => {
  it('mène au tableau du loto', async () => {
    await TestBed.configureTestingModule({
      declarations: [BingoEventComponent, PillButtonComponent],
      imports: [CommonModule, RouterLink],
      providers: [provideRouter([]), {provide: MatDialog, useValue: {}}],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    const fixture = TestBed.createComponent(BingoEventComponent);

    fixture.componentRef.setInput('vpdEvent', liveLoto(1, [], {parties: []}));
    fixture.detectChanges();

    const link = [...fixture.nativeElement.querySelectorAll('a')]
      .find((anchor: HTMLAnchorElement) => anchor.textContent?.includes('Ouvrir le tableau du loto'));
    expect(link?.getAttribute('href')).toBe('/evenement/event-1/loto-tableau');
  });
});
