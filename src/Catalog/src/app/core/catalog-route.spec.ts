import {isKnownCatalogRoute} from './catalog-route';
import {catalogRobotsForUrl} from './catalog-robots';

describe('isKnownCatalogRoute', () => {
  it('recognizes the public book suggestion route and its URL variants', () => {
    expect(isKnownCatalogRoute('/trouver-mon-prochain-livre')).toBeTrue();
    expect(isKnownCatalogRoute('/trouver-mon-prochain-livre?source=website')).toBeTrue();
    expect(isKnownCatalogRoute('/trouver-mon-prochain-livre/')).toBeTrue();
  });

  it('continues to recognize the tour destinations', () => {
    expect(isKnownCatalogRoute('/')).toBeTrue();
    expect(isKnownCatalogRoute('/prochaines-dates')).toBeTrue();
    expect(isKnownCatalogRoute('/compte')).toBeTrue();
  });

  it('does not recognize unknown routes', () => {
    expect(isKnownCatalogRoute('/inconnue')).toBeFalse();
  });

  it('keeps the public suggestion route indexable', () => {
    expect(catalogRobotsForUrl('/trouver-mon-prochain-livre')).toBe('index, follow');
  });
});
