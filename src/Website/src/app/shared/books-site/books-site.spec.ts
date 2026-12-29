import {
  BOOKS_FAIR_START_DAY,
  BOOKS_LAUNCH_LAST_DAY,
  BOOKS_SITE_URL,
  BOOKS_TOUR_STEPS,
  booksBannerText,
  isBooksLaunchActive,
} from './books-site';

describe('books-site launch content', () => {
  it('uses the approved site URL and launch dates', () => {
    expect(BOOKS_SITE_URL).toBe('https://livres.volepapillondamour.fr');
    expect(BOOKS_FAIR_START_DAY).toBe('2027-01-20');
    expect(BOOKS_LAUNCH_LAST_DAY).toBe('2027-01-25');
  });

  it('keeps the launch active through the last Paris calendar day', () => {
    expect(isBooksLaunchActive(new Date('2027-01-25T22:59:00Z'))).toBeTrue();
    expect(isBooksLaunchActive(new Date('2027-01-25T23:00:00Z'))).toBeFalse();
  });

  it('changes the welcome copy on the first day of the fair in Paris', () => {
    expect(booksBannerText(new Date('2027-01-19T12:00:00Z'))).toBe(
      'Cherchez un titre, trouvez une idée de lecture et préparez votre visite avant la prochaine bourse, du 20 au 25 janvier 2027 à Andrézieux-Bouthéon.',
    );
    expect(booksBannerText(new Date('2027-01-19T23:00:00Z'))).toBe(
      'Cherchez un titre, trouvez une idée de lecture et préparez votre visite à la bourse, du 20 au 25 janvier 2027 à Andrézieux-Bouthéon.',
    );
  });

  it('contains the four approved tour steps and complete destination URLs', () => {
    expect(BOOKS_TOUR_STEPS).toEqual([
      {
        title: 'Cherchez votre livre avant de venir.',
        description: 'Plus de 20 000 titres, par titre, auteur ou code-barres. Vous voyez tout de suite si un exemplaire est disponible.',
        accountLabel: 'Sans compte',
        ctaLabel: 'Chercher un livre',
        url: 'https://livres.volepapillondamour.fr/',
      },
      {
        title: 'Dites ce que vous avez aimé, trouvez la suite.',
        description: 'Ajoutez un coup de cœur. Le site vous montre les livres de la bourse qui lui ressemblent, avec un indice de confiance en cœurs.',
        accountLabel: 'Sans compte',
        ctaLabel: 'Trouver mon prochain livre',
        url: 'https://livres.volepapillondamour.fr/trouver-mon-prochain-livre',
      },
      {
        title: 'Préparez votre visite.',
        description: 'Notez dans Ma sélection les livres à retrouver sur place, puis consultez les dates, les horaires et l’adresse. Rien n’est réservé.',
        accountLabel: 'Sans compte',
        ctaLabel: 'Voir les prochaines dates',
        url: 'https://livres.volepapillondamour.fr/prochaines-dates',
      },
      {
        title: 'Il n’est pas encore là ? Suivez-le.',
        description: 'Vous recevez un e-mail dès qu’un exemplaire arrive à la bourse. Suivez un titre ou une édition précise.',
        accountLabel: 'Avec un compte gratuit',
        ctaLabel: 'Créer mon compte',
        url: 'https://livres.volepapillondamour.fr/compte',
      },
    ]);
  });
});
