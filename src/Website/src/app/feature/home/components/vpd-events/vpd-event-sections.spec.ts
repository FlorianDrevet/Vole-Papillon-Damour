import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DesignSystemModule } from '@vpd/ui';

import { VpdEventSections } from './vpd-event-sections';
import { AxiosService } from '../../../../shared/services/axios.service';
import { MethodEnum } from '../../../../shared/enums/method.enum';
import { VpdEventEnum } from '../../../../shared/enums/vpdEvent.enum';

describe('VpdEventSections', () => {
  let component: VpdEventSections;
  let fixture: ComponentFixture<VpdEventSections>;
  let axiosServiceSpy: jasmine.SpyObj<AxiosService>;

  const createEventResponse = (
    id: string,
    eventType: string,
    dateStart: string,
    hourOpenDoors: string | null = null,
    liveTheme: 'Classic' | 'Halloween' | 'NewYear' = 'Classic',
  ) => ({
    id,
    eventType,
    liveTheme,
    dateStart,
    dateEnd: null,
    hourOpenDoors,
    name: `Évènement ${id}`,
    city: 'Verrières'
  });

  const configureRequests = (events: unknown) => {
    axiosServiceSpy.request.and.callFake((method: MethodEnum, url: string) => {
      if (method !== MethodEnum.GET || url !== '/asso-events') {
        return Promise.reject(new Error(`Unexpected request ${method} ${url}`));
      }

      return Promise.resolve(events);
    });
  };

  const createComponent = async () => {
    fixture = TestBed.createComponent(VpdEventSections);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    axiosServiceSpy = jasmine.createSpyObj<AxiosService>('AxiosService', ['request']);

    await TestBed.configureTestingModule({
      declarations: [VpdEventSections],
      imports: [DesignSystemModule],
      providers: [
        { provide: AxiosService, useValue: axiosServiceSpy }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
  });

  it('should keep the three closest events, whatever their type', async () => {
    configureRequests([
      createEventResponse('books-1', 'Books', '2026-06-10T10:00:00.000Z'),
      createEventResponse('bingo-1', 'Bingo', '2026-05-12T10:00:00.000Z'),
      createEventResponse('bingo-2', 'Bingo', '2026-05-20T10:00:00.000Z'),
      createEventResponse('bingo-3', 'Bingo', '2026-05-28T10:00:00.000Z')
    ]);

    await createComponent();

    expect(component.upcomingEvents().map(event => event.id)).toEqual(['bingo-1', 'bingo-2', 'bingo-3']);
  });

  it('should map dates and event type of the displayed events', async () => {
    configureRequests([createEventResponse('bingo-1', 'Bingo', '2026-05-12T10:00:00.000Z')]);

    await createComponent();

    const event = component.upcomingEvents()[0];
    expect(event.dateStart instanceof Date).toBeTrue();
    expect(event.eventType).toBe(VpdEventEnum.Bingo);
  });

  it('should render opening times as UTC wall-clock values', async () => {
    configureRequests([
      createEventResponse('books-1', 'Books', '2026-10-12T00:00:00.000Z', '2026-10-12T14:00:00.000Z')
    ]);

    await createComponent();

    expect(component.isLoading()).toBeFalse();
    expect(component.upcomingEvents().length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('14:00');
  });

  it('should render the event time consistently with the detail page for each event type', async () => {
    configureRequests([
      createEventResponse('bingo-1', 'Bingo', '2026-10-12T18:00:00.000Z', '2026-10-12T17:30:00.000Z'),
      createEventResponse('books-1', 'Books', '2026-10-13T00:00:00.000Z', '2026-10-13T14:00:00.000Z'),
      createEventResponse('other-1', 'Other', '2026-10-14T19:00:00.000Z')
    ]);

    await createComponent();

    const eventCards = (Array.from(fixture.nativeElement.querySelectorAll('a')) as HTMLAnchorElement[])
      .filter(card => card.textContent?.includes('Évènement'));

    expect(eventCards.length).toBe(3);
    expect(eventCards[0].textContent).toContain('18:00');
    expect(eventCards[0].textContent).not.toContain('17:30');
    expect(eventCards[1].textContent).toContain('14:00');
    expect(eventCards[2].textContent).toContain('19:00');
  });

  it('adds the countdown and visual identity to the next three event cards', async () => {
    const todayParts = new Intl.DateTimeFormat('fr-CA', {
      timeZone: 'Europe/Paris',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date()).split('-').map(Number);
    const tomorrow = new Date(Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2] + 1, 12));
    const dayAfter = new Date(Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2] + 2, 12));
    const thirdDay = new Date(Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2] + 3, 12));
    configureRequests([
      createEventResponse('halloween', 'Bingo', tomorrow.toISOString(), null, 'Halloween'),
      createEventResponse('books', 'Books', dayAfter.toISOString()),
      createEventResponse('classic', 'Bingo', thirdDay.toISOString()),
    ]);

    await createComponent();

    const cards = [...fixture.nativeElement.querySelectorAll('.home-event-card')] as HTMLElement[];
    expect(cards.length).toBe(3);
    expect(cards[0].textContent).toContain('Demain');
    expect(cards[0].querySelector('vpd-citrouille')).not.toBeNull();
    expect(cards[1].querySelector('vpd-papillon')).not.toBeNull();
    expect(cards[2].querySelector('vpd-boule-bingo')).not.toBeNull();
  });

  it('dresses a NewYear loto card with the year of the event instead of the blue ball', async () => {
    configureRequests([
      createEventResponse('new-year', 'Bingo', '2027-01-03T14:00:00Z', null, 'NewYear'),
    ]);

    await createComponent();

    const card = fixture.nativeElement.querySelector('.home-event-card') as HTMLElement;
    expect(card.classList).toContain('home-event-card--new-year');
    expect(card.getAttribute('data-zone')).toBe('E7-carte-nouvel-an');
    expect(card.querySelector('.home-event-card__year')?.textContent?.trim()).toBe('2027');
    expect(card.querySelector('vpd-boule-fete')).not.toBeNull();
    expect(card.querySelector('vpd-boule-bingo')).toBeNull();
  });

  it('should keep upcomingEvents empty when the request fails', async () => {
    axiosServiceSpy.request.and.returnValue(Promise.reject(new Error('Request failed')));

    await createComponent();

    expect(component.upcomingEvents()).toEqual([]);
  });

  it('should render three skeleton cards while upcoming events are loading', async () => {
    let resolveRequest!: (events: unknown[]) => void;
    axiosServiceSpy.request.and.returnValue(new Promise(resolve => {
      resolveRequest = resolve;
    }));

    fixture = TestBed.createComponent(VpdEventSections);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.vpd-loader-skeleton-card').length).toBe(3);

    resolveRequest([]);
    await fixture.whenStable();
  });
});
