import {isKnownCatalogRoute} from './catalog-route';
import {catalogRobotsForUrl} from './catalog-robots';

describe('catalogRobotsForUrl', () => {
  it('keeps member and administration routes out of search indexes', () => {
    expect(catalogRobotsForUrl('/compte')).toBe('noindex, nofollow');
    expect(catalogRobotsForUrl('/compte?returnUrl=%2F')).toBe('noindex, nofollow');
    expect(catalogRobotsForUrl('/administration/')).toBe('noindex, nofollow');
    expect(catalogRobotsForUrl('/administration/medias')).toBe('noindex, nofollow');
    expect(catalogRobotsForUrl('/administration/statistics?tab=evolution')).toBe('noindex, nofollow');
    expect(catalogRobotsForUrl('/desinscription')).toBe('noindex, nofollow');
  });

  it('keeps public routes indexable', () => {
    expect(catalogRobotsForUrl('/')).toBe('index, follow');
    expect(catalogRobotsForUrl('/recherche?q=livre')).toBe('index, follow');
    expect(catalogRobotsForUrl('/donnees-personnelles')).toBe('index, follow');
    expect(catalogRobotsForUrl('/livres/un-livre-9782070612758#details')).toBe('index, follow');
    expect(catalogRobotsForUrl('/medias/01234567-89ab-cdef-0123-456789abcdef')).toBe('index, follow');
  });

  it('marks unknown routes as non-indexable', () => {
    expect(catalogRobotsForUrl('/une-route-inconnue')).toBe('noindex, nofollow');
  });

  it('recognizes valid administration workspaces without accepting arbitrary nested paths', () => {
    expect(isKnownCatalogRoute('/administration/catalogue')).toBeTrue();
    expect(isKnownCatalogRoute('/administration/inventory')).toBeFalse();
    expect(isKnownCatalogRoute('/administration/not-a-workspace')).toBeFalse();
    expect(isKnownCatalogRoute('/administration/inventory/details')).toBeFalse();
  });
});
