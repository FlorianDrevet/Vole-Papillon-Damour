import {parisDay} from './countdown';

/** NA-02 · Année de la date de début, à l'heure de Paris ; `null` sans date exploitable. */
export function eventYear(event: {dateStart: Date | string} | null | undefined): string | null {
  const start = event?.dateStart;
  if (!start || Number.isNaN(new Date(start).getTime())) {
    return null;
  }
  return parisDay(start).slice(0, 4);
}
