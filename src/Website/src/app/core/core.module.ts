import { NgModule } from '@angular/core';
import {CommonModule, NgOptimizedImage} from '@angular/common';
import { FooterComponent } from './layouts/footer/footer.component';
import { NavigationComponent } from './layouts/navigation/navigation.component';
import {RouterLink, RouterLinkActive} from "@angular/router";
import { NavigationMobileComponent } from './layouts/navigation/navigation-mobile/navigation-mobile.component';
import { CarouselComponent } from './layouts/footer/components/carousel/carousel.component';
import {SharedModule} from "../shared/shared.module";
import { TodayBannerComponent } from './layouts/today-banner/today-banner.component';
import { TodayBannerHalloweenComponent } from './layouts/today-banner/today-banner-halloween.component';
import { TodayBannerNewYearComponent } from './layouts/today-banner/today-banner-new-year.component';
import {BooksSiteTourComponent} from './layouts/books-site-tour/books-site-tour.component';



@NgModule({
  declarations: [
    FooterComponent,
    NavigationComponent,
    NavigationMobileComponent,
    CarouselComponent,
    TodayBannerComponent,
    BooksSiteTourComponent,
  ],
  exports: [
    FooterComponent,
    NavigationComponent,
    CarouselComponent,
    BooksSiteTourComponent,
  ],
  imports: [
    CommonModule,
    RouterLink,
    RouterLinkActive,
    NgOptimizedImage,
    TodayBannerHalloweenComponent,
    TodayBannerNewYearComponent,
    SharedModule
  ]
})
export class CoreModule { }
