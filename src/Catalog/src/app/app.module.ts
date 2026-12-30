import {registerLocaleData} from '@angular/common';
import {provideHttpClient, withFetch, withInterceptors} from '@angular/common/http';
import {LOCALE_ID, NgModule, provideZonelessChangeDetection} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {BrowserModule, provideClientHydration, withEventReplay, withNoIncrementalHydration} from '@angular/platform-browser';

import localeFr from '@angular/common/locales/fr';

import {AppRoutingModule} from './app-routing.module';
import {AppComponent} from './app.component';
import {CatalogBookDetailPageComponent} from './features/book-detail/catalog-book-detail-page.component';
import {SimilarBooksComponent} from './features/book-detail/similar-books/similar-books.component';
import {ForYouSectionComponent} from './features/home/for-you/for-you-section.component';
import {CatalogHomePageComponent} from './features/home/catalog-home-page.component';
import {LegalPageComponent} from './features/legal/legal-page.component';
import {MediaDetailComponent} from './features/unified-catalog/media-detail.component';
import {UnifiedCatalogComponent} from './features/unified-catalog/unified-catalog.component';
import {CatalogSearchPageComponent} from './features/search/catalog-search-page.component';
import {CatalogSearchShellComponent} from './features/search/catalog-search-shell.component';
import {CatalogSupportSelectorComponent} from './features/search/catalog-support-selector.component';
import {CatalogWorkPageComponent} from './features/work/catalog-work-page.component';
import {BookCardComponent} from './shared/book-card/book-card.component';
import {CatalogAccountPageComponent} from './features/account/catalog-account-page.component';
import {AccountSelectionComponent} from './features/account/selection/account-selection.component';
import {NotFoundReportDialogComponent} from './features/account/selection/not-found-report-dialog.component';
import {AccountCardComponent} from './features/account/card/account-card.component';
import {AccountPurchasesComponent} from './features/account/purchases/account-purchases.component';
import {CatalogUnsubscribePageComponent} from './features/account/catalog-unsubscribe-page.component';
import {CatalogFooterComponent} from './core/layouts/footer/catalog-footer.component';
import {CatalogNavigationComponent} from './core/layouts/navigation/catalog-navigation.component';
import {CatalogCookieBannerComponent} from './shared/components/cookie-banner/catalog-cookie-banner.component';
import {CatalogAuthPromptComponent} from './shared/components/auth-prompt/catalog-auth-prompt.component';
import {SelectionButtonComponent} from './shared/components/selection-button/selection-button.component';
import {CatalogNotFoundPageComponent} from './features/not-found/catalog-not-found-page.component';
import {CatalogRareBookDetailPageComponent} from './features/rare-books/catalog-rare-book-detail-page.component';
import {CatalogRareBooksPageComponent} from './features/rare-books/catalog-rare-books-page.component';
import {CatalogRareBookCardComponent} from './shared/rare-book-card/rare-book-card.component';
import {AddFavoritePanelComponent} from './features/favorites/add-favorite-panel/add-favorite-panel.component';
import {CatalogFavoritesPageComponent} from './features/favorites/catalog-favorites-page.component';
import {AccountStepDialogComponent} from './features/favorites/account-step-dialog/account-step-dialog.component';
import {FavoriteListComponent} from './features/favorites/favorite-list.component';
import {SuggestionGridComponent} from './features/favorites/suggestion-grid.component';
import {BrowserStorageBannerComponent} from './features/favorites/browser-storage-banner.component';
import {MinimumHeartsControlComponent} from './features/favorites/minimum-hearts-control.component';
import {HeartsComponent} from './shared/components/hearts/hearts.component';
import {CatalogCoverModule} from './shared/catalog-cover.module';
import {DesignSystemModule} from '@vpd/ui';
import {catalogAuthInterceptor} from './core/catalog-auth.interceptor';

registerLocaleData(localeFr);

@NgModule({
  declarations: [
    AppComponent,
    CatalogHomePageComponent,
    CatalogSearchPageComponent,
    CatalogSearchShellComponent,
    UnifiedCatalogComponent,
    MediaDetailComponent,
    CatalogBookDetailPageComponent,
    SimilarBooksComponent,
    ForYouSectionComponent,
    CatalogWorkPageComponent,
    LegalPageComponent,
    BookCardComponent,
    CatalogAccountPageComponent,
    AccountSelectionComponent,
    NotFoundReportDialogComponent,
    AccountCardComponent,
    AccountPurchasesComponent,
    CatalogUnsubscribePageComponent,
    CatalogNavigationComponent,
    CatalogFooterComponent,
    CatalogCookieBannerComponent,
    CatalogNotFoundPageComponent,
    CatalogAuthPromptComponent,
    SelectionButtonComponent,
    CatalogRareBooksPageComponent,
    CatalogRareBookDetailPageComponent,
    CatalogRareBookCardComponent,
    AddFavoritePanelComponent,
    CatalogFavoritesPageComponent,
    AccountStepDialogComponent,
    FavoriteListComponent,
    SuggestionGridComponent,
    BrowserStorageBannerComponent,
    MinimumHeartsControlComponent,
    HeartsComponent,
  ],
  imports: [
    CatalogSupportSelectorComponent,
    BrowserModule,
    FormsModule,
    CatalogCoverModule,
    AppRoutingModule,
    DesignSystemModule,
  ],
  providers: [
    {provide: LOCALE_ID, useValue: 'fr-FR'},
    provideHttpClient(withFetch(), withInterceptors([catalogAuthInterceptor])),
    provideZonelessChangeDetection(),
    provideClientHydration(withEventReplay(), withNoIncrementalHydration()),
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
