import {parisDay} from '../events/countdown';

export const BOOKS_SITE_URL = 'https://livres.volepapillondamour.fr';
export const BOOKS_FAIR_START_DAY = '2027-01-20';
export const BOOKS_LAUNCH_LAST_DAY = '2027-01-25';

export interface BooksTourStep {
  title: string;
  description: string;
  accountLabel: 'Sans compte' | 'Avec un compte gratuit';
  ctaLabel: string;
  url: string;
}

export const BOOKS_TOUR_STEPS: readonly BooksTourStep[] = [
  {
    title: 'Cherchez votre livre avant de venir.',
    description: 'Plus de 20 000 titres, par titre, auteur ou code-barres. Vous voyez tout de suite si un exemplaire est disponible.',
    accountLabel: 'Sans compte',
    ctaLabel: 'Chercher un livre',
    url: `${BOOKS_SITE_URL}/`,
  },
  {
    title: 'Dites ce que vous avez aimé, trouvez la suite.',
    description: 'Ajoutez un coup de cœur. Le site vous montre les livres de la bourse qui lui ressemblent, avec un indice de confiance en cœurs.',
    accountLabel: 'Sans compte',
    ctaLabel: 'Trouver mon prochain livre',
    url: `${BOOKS_SITE_URL}/trouver-mon-prochain-livre`,
  },
  {
    title: 'Préparez votre visite.',
    description: 'Notez dans Ma sélection les livres à retrouver sur place, puis consultez les dates, les horaires et l’adresse. Rien n’est réservé.',
    accountLabel: 'Sans compte',
    ctaLabel: 'Voir les prochaines dates',
    url: `${BOOKS_SITE_URL}/prochaines-dates`,
  },
  {
    title: 'Il n’est pas encore là ? Suivez-le.',
    description: 'Vous recevez un e-mail dès qu’un exemplaire arrive à la bourse. Suivez un titre ou une édition précise.',
    accountLabel: 'Avec un compte gratuit',
    ctaLabel: 'Créer mon compte',
    url: `${BOOKS_SITE_URL}/compte`,
  },
];

const BEFORE_FAIR_BANNER_TEXT = 'Cherchez un titre, trouvez une idée de lecture et préparez votre visite avant la prochaine bourse, du 20 au 25 janvier 2027 à Andrézieux-Bouthéon.';
const DURING_FAIR_BANNER_TEXT = 'Cherchez un titre, trouvez une idée de lecture et préparez votre visite à la bourse, du 20 au 25 janvier 2027 à Andrézieux-Bouthéon.';

/** The launch ends at Paris midnight after the last day of the fair. */
export function isBooksLaunchActive(now: Date): boolean {
  return parisDay(now) <= BOOKS_LAUNCH_LAST_DAY;
}

/** Pick the welcome copy by the Paris calendar day, shared by SSR and browser. */
export function booksBannerText(now: Date): string {
  return parisDay(now) < BOOKS_FAIR_START_DAY
    ? BEFORE_FAIR_BANNER_TEXT
    : DURING_FAIR_BANNER_TEXT;
}
