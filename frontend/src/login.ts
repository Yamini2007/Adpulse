import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <div class="card" style="max-width:440px;margin:24px auto">
      <h2>Log in or register</h2>
      <form #f="ngForm">
        <div>
          <input name="email" type="email" placeholder="Email" [(ngModel)]="email" required email style="width:94%">
        </div>
        <div>
          <input name="password" type="password" placeholder="Password (8+ characters)" [(ngModel)]="password" required minlength="8" maxlength="64" style="width:94%">
        </div>
        <div style="margin-top:8px">
          <button type="button" [disabled]="f.invalid" (click)="login()">Log in</button>
          <button type="button" class="secondary" [disabled]="f.invalid" (click)="register()">Register</button>
        </div>
      </form>
      <p class="status-msg" role="status">{{ message() }}</p>
    </div>
  `,
})
export class Login {
  private auth = inject(AuthService);
  private router = inject(Router);
  email = '';
  password = '';
  message = signal('');

  login() {
    this.auth.login(this.email, this.password).subscribe({
      next: () => this.router.navigateByUrl('/'),
      error: (e) =>
        this.message.set(e.status === 401 ? 'Wrong email or password' : 'Login failed. Is the backend running?'),
    });
  }

  register() {
    this.auth.register(this.email, this.password).subscribe({
      next: () => this.message.set('Registered. You can log in now.'),
      error: (e) =>
        this.message.set(e.status === 409 ? 'That email is already registered' : 'Registration failed'),
    });
  }
}
