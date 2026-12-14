import {Component, computed, inject, signal, ChangeDetectionStrategy} from '@angular/core';
import {ActivatedRoute} from '@angular/router';

import {environment} from '../../../environments/environment';
import {AuthSessionService} from '../../shared/auth/auth-session.service';
import {
  HOME_ROUTE,
  REAUTHENTICATION_PROMPT,
  RETURN_URL_QUERY_PARAM,
  SESSION_REJECTED_REASON,
} from '../../shared/auth/msal-config';

/**
 * Écran de connexion.
 *
 * Il gère aussi le cas « déjà connecté » : l'application y renvoie quand un appel
 * à l'API est refusé. Le compte reste visible, avec une action pour renouveler la
 * session du même compte ou se connecter avec un autre.
 */
@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LoginComponent {
  private readonly authSession = inject(AuthSessionService);
  private readonly route = inject(ActivatedRoute);

  protected readonly homeRoute = HOME_ROUTE;
  protected readonly isKeycloak = this.authSession.isKeycloak;
  protected readonly websiteUrl = environment.url_vpd_web_site;
  protected readonly isAuthenticated = this.authSession.isAuthenticated;
  protected readonly displayName = this.authSession.displayName;
  protected readonly email = this.authSession.email;
  protected readonly initials = this.authSession.initials;

  protected readonly hasFailed = signal(false);

  /** Renseigné par l'intercepteur HTTP quand une session n'est plus acceptée. */
  protected readonly wasSessionRejected = computed(
    () => this.route.snapshot.queryParamMap.get('raison') === SESSION_REJECTED_REASON,
  );

  protected onLoginClick(): void {
    this.hasFailed.set(false);

    // Une erreur du fournisseur local ou une redirection interrompue reste
    // visible et propose une action de récupération sur l'écran de connexion.
    const returnUrl = this.route.snapshot.queryParamMap.get(RETURN_URL_QUERY_PARAM)
      ?? this.homeRoute;
    const prompt = this.wasSessionRejected() && this.isAuthenticated()
      ? REAUTHENTICATION_PROMPT
      : undefined;
    this.authSession.login(returnUrl, prompt).subscribe({
      error: () => this.hasFailed.set(true),
    });
  }

  protected onLogoutClick(): void {
    this.authSession.logout().subscribe({
      error: () => this.hasFailed.set(true),
    });
  }

  protected resetSession(): void {
    this.authSession.resetSession();
  }
}
