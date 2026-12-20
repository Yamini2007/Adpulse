import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authGuard, AuthService, jwtInterceptor } from './auth';
import { Login } from './login';
import { Manage } from './manage';

describe('AdPulse Frontend Unit Tests', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('AuthService stores token on login and clears it on logout', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);

    expect(auth.isAuthenticated()).toBe(false);
    let resultToken = '';
    auth.login('user@example.com', 'password123').subscribe((r) => (resultToken = r.token));

    const req = http.expectOne('/api/v1/auth/login');
    expect(req.request.method).toBe('POST');
    req.flush({ token: 'jwt-abc-123' });

    expect(resultToken).toBe('jwt-abc-123');
    expect(auth.getToken()).toBe('jwt-abc-123');
    expect(auth.isAuthenticated()).toBe(true);

    auth.logout();
    expect(auth.isAuthenticated()).toBe(false);
    http.verify();
  });

  it('jwtInterceptor attaches Bearer token to API requests, skips /auth/, and redirects on 401', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([jwtInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    const httpClient = TestBed.inject(HttpClient);
    const httpMock = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    sessionStorage.setItem('token', 'my-jwt');

    httpClient.get('/api/v1/campaigns').subscribe({ error: () => {} });
    const apiReq = httpMock.expectOne('/api/v1/campaigns');
    expect(apiReq.request.headers.get('Authorization')).toBe('Bearer my-jwt');
    apiReq.flush({ detail: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    expect(sessionStorage.getItem('token')).toBeNull();
    expect(navSpy).toHaveBeenCalledWith('/login');

    sessionStorage.setItem('token', 'my-jwt');
    httpClient.post('/api/v1/auth/login', {}).subscribe();
    const authReq = httpMock.expectOne('/api/v1/auth/login');
    expect(authReq.request.headers.has('Authorization')).toBe(false);
    authReq.flush({ token: 'x' });
    httpMock.verify();
  });

  it('authGuard allows authenticated users and redirects unauthenticated users to /login', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });

    const route = {} as ActivatedRouteSnapshot;
    const state = {} as RouterStateSnapshot;

    const unauth = TestBed.runInInjectionContext(() => authGuard(route, state));
    expect(unauth instanceof UrlTree).toBe(true);
    expect((unauth as UrlTree).toString()).toBe('/login');

    sessionStorage.setItem('token', 'valid-token');
    const allowed = TestBed.runInInjectionContext(() => authGuard(route, state));
    expect(allowed).toBe(true);
  });

  it('Login form disables submit until email and 8+ char password are valid', async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    expect(buttons[0].disabled).toBe(true);
    expect(buttons[1].disabled).toBe(true);

    const emailInput = fixture.nativeElement.querySelector('input[name="email"]') as HTMLInputElement;
    const passInput = fixture.nativeElement.querySelector('input[name="password"]') as HTMLInputElement;
    emailInput.value = 'valid@example.com';
    emailInput.dispatchEvent(new Event('input'));
    passInput.value = 'short';
    passInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(buttons[0].disabled).toBe(true);

    passInput.value = 'password123';
    passInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(buttons[0].disabled).toBe(false);
    expect(buttons[1].disabled).toBe(false);
  });

  it('Manage campaign form validates required fields and advertiser selection', async () => {
    await TestBed.configureTestingModule({
      imports: [Manage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    const httpMock = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Manage);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/advertisers').flush([{ id: 1, name: 'Acme' }]);
    httpMock.expectOne('/api/v1/campaigns').flush([]);
    fixture.detectChanges();
    await fixture.whenStable();

    const createBtn = fixture.nativeElement.querySelector('form button[type="button"]') as HTMLButtonElement;
    expect(createBtn.disabled).toBe(true);

    fixture.componentInstance.form.name = 'Brand Search';
    fixture.componentInstance.form.region = 'North';
    fixture.componentInstance.form.budget = 500;
    fixture.componentInstance.form.advertiserId = 1;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(createBtn.disabled).toBe(false);
    httpMock.verify();
  });
});
