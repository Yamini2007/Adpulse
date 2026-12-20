import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Alerts } from './alerts';
import { authGuard, AuthService, jwtInterceptor } from './auth';
import { CampaignDetail } from './campaign-detail';
import { Dashboard } from './dashboard';
import { Login } from './login';
import { Manage } from './manage';
import { Recommendations } from './recommendations';
import { Regions } from './regions';
import { Settings } from './settings';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header>
      <h1>AdPulse</h1>
      <nav>
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Dashboard</a>
        <a routerLink="/manage" routerLinkActive="active">Campaigns</a>
        <a routerLink="/alerts" routerLinkActive="active">Alerts</a>
        <a routerLink="/recommendations" routerLinkActive="active">Recommendations</a>
        <a routerLink="/regions" routerLinkActive="active">Regions</a>
        <a routerLink="/settings" routerLinkActive="active">Settings</a>
        @if (auth.isAuthenticated()) {
          <button class="secondary" (click)="logout()">Log out</button>
        }
      </nav>
    </header>
    <router-outlet />
  `,
})
class App {
  auth = inject(AuthService);
  private router = inject(Router);

  logout() {
    this.auth.logout();
    this.router.navigateByUrl('/login');
  }
}

bootstrapApplication(App, {
  providers: [
    provideHttpClient(withInterceptors([jwtInterceptor])),
    provideRouter([
      { path: 'login', component: Login },
      { path: '', component: Dashboard, canActivate: [authGuard] },
      { path: 'manage', component: Manage, canActivate: [authGuard] },
      { path: 'campaigns/:id', component: CampaignDetail, canActivate: [authGuard] },
      { path: 'alerts', component: Alerts, canActivate: [authGuard] },
      { path: 'recommendations', component: Recommendations, canActivate: [authGuard] },
      { path: 'regions', component: Regions, canActivate: [authGuard] },
      { path: 'settings', component: Settings, canActivate: [authGuard] },
      { path: '**', redirectTo: '' },
    ]),
  ],
}).catch(console.error);
