import {eventYear} from './event-year';

describe('eventYear', () => {
  it('returns the year of the start date', () => {
    expect(eventYear({dateStart: '2027-01-03T12:00:00Z'})).toBe('2027');
  });

  it('reads the year on the Paris clock', () => {
    expect(eventYear({dateStart: new Date('2026-12-31T23:30:00Z')})).toBe('2027');
  });

  it('returns null without a usable date', () => {
    expect(eventYear(null)).toBeNull();
    expect(eventYear(undefined)).toBeNull();
    expect(eventYear({} as never)).toBeNull();
    expect(eventYear({dateStart: ''})).toBeNull();
    expect(eventYear({dateStart: 'pas une date'})).toBeNull();
  });
});
