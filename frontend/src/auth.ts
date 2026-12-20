import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, tap, throwError } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private readonly storageKey = 'token';

  getToken(): string | null {
    return sessionStorage.getItem(this.storageKey);
  }

  isAuthenticated(): boolean {
    return !!this.getToken();
  }

  login(email: string, password: string) {
    return this.http
      .post<{ token: string }>('/api/v1/auth/login', { email, password })
      .pipe(tap((res) => sessionStorage.setItem(this.storageKey, res.token)));
  }

  register(email: string, password: string) {
    return this.http.post('/api/v1/auth/register', { email, password });
  }

  logout() {
    sessionStorage.removeItem(this.storageKey);
  }
}

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.getToken();
  const isAuth = req.url.includes('/auth/');
  const out = token && !isAuth ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(out).pipe(
    catchError((e) => {
      if (e.status === 401 && !isAuth) {
        auth.logout();
        router.navigateByUrl('/login');
      }
      return throwError(() => e);
    }),
  );
};

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() || inject(Router).parseUrl('/login');
};
