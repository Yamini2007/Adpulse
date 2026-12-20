import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

export interface Advertiser {
  id: number;
  name: string;
}

export interface Campaign {
  id: number;
  externalId: string;
  name: string;
  region: string;
  status: string;
  budget: number;
  advertiserId: number;
  advertiserName: string;
}

const blank = () => ({ id: 0, externalId: '', name: '', region: '', status: 'ACTIVE', budget: 0, advertiserId: 0 });

@Component({
  selector: 'app-manage',
  imports: [FormsModule, RouterLink],
  template: `
    <p class="status-msg" role="status">{{ message() }}</p>

    <div class="card">
      <h2>Advertisers</h2>
      <input placeholder="Advertiser name" [(ngModel)]="adv.name">
      <button [disabled]="!adv.name.trim()" (click)="saveAdvertiser()">{{ adv.id ? 'Update' : 'Add' }}</button>
      @if (adv.id) { <button class="secondary" (click)="adv = { id: 0, name: '' }">Cancel</button> }
      @for (a of advertisers(); track a.id) {
        <p>
          <strong>{{ a.name }}</strong>
          <button class="secondary" (click)="adv = { id: a.id, name: a.name }">Edit</button>
          <button class="danger" (click)="remove('advertisers', a.id)">Delete</button>
        </p>
      } @empty { <p>No advertisers yet.</p> }
    </div>

    <div class="card">
      <h2>Campaigns</h2>
      <form #f="ngForm">
        <input name="n" placeholder="Name" [(ngModel)]="form.name" required maxlength="120">
        <input name="e" placeholder="External ID (optional)" [(ngModel)]="form.externalId" maxlength="120">
        <input name="r" placeholder="Region" [(ngModel)]="form.region" required>
        <input name="b" type="number" aria-label="Budget" placeholder="Budget" [(ngModel)]="form.budget" required min="0">
        <select name="s" [(ngModel)]="form.status">
          <option>ACTIVE</option>
          <option>PAUSED</option>
          <option>ENDED</option>
        </select>
        <select name="a" [(ngModel)]="form.advertiserId" required>
          <option [ngValue]="0">Choose advertiser</option>
          @for (a of advertisers(); track a.id) { <option [ngValue]="a.id">{{ a.name }}</option> }
        </select>
        <button type="button" [disabled]="f.invalid || !form.advertiserId" (click)="saveCampaign()">
          {{ form.id ? 'Update' : 'Create' }}
        </button>
        @if (form.id) { <button type="button" class="secondary" (click)="form = blankForm()">Cancel</button> }
      </form>
      <input placeholder="Search name, region or status" [(ngModel)]="search" style="width:260px">
      <table>
        <tr><th>Name</th><th>External ID</th><th>Advertiser</th><th>Region</th><th>Status</th><th>Budget</th><th>Actions</th></tr>
        @for (c of shown(); track c.id) {
          <tr>
            <td><a [routerLink]="['/campaigns', c.id]">{{ c.name }}</a></td>
            <td><code>{{ c.externalId }}</code></td>
            <td>{{ c.advertiserName }}</td>
            <td>{{ c.region }}</td>
            <td>{{ c.status }}</td>
            <td>{{ c.budget }}</td>
            <td>
              <button class="secondary" (click)="edit(c)">Edit</button>
              <button class="danger" (click)="remove('campaigns', c.id)">Delete</button>
            </td>
          </tr>
        } @empty { <tr><td colspan="7">No campaigns found.</td></tr> }
      </table>
    </div>
  `,
})
export class Manage {
  private http = inject(HttpClient);
  advertisers = signal<Advertiser[]>([]);
  campaigns = signal<Campaign[]>([]);
  message = signal('');
  adv = { id: 0, name: '' };
  form = blank();
  search = '';
  blankForm = blank;

  ngOnInit() {
    this.load();
  }

  load() {
    this.http.get<Advertiser[]>('/api/v1/advertisers').subscribe({ next: (a) => this.advertisers.set(a), error: this.fail });
    this.http.get<Campaign[]>('/api/v1/campaigns').subscribe({ next: (c) => this.campaigns.set(c), error: this.fail });
  }

  shown() {
    const q = this.search.toLowerCase();
    return this.campaigns().filter((c) => `${c.name} ${c.region} ${c.status} ${c.externalId}`.toLowerCase().includes(q));
  }

  edit(c: Campaign) {
    this.form = {
      id: c.id,
      externalId: c.externalId,
      name: c.name,
      region: c.region,
      status: c.status,
      budget: c.budget,
      advertiserId: c.advertiserId,
    };
  }

  saveAdvertiser() {
    const { id, name } = this.adv;
    this.run(
      id ? this.http.put(`/api/v1/advertisers/${id}`, { name }) : this.http.post('/api/v1/advertisers', { name }),
      () => (this.adv = { id: 0, name: '' }),
    );
  }

  saveCampaign() {
    const id = this.form.id;
    const payload = {
      name: this.form.name,
      externalId: this.form.externalId || null,
      region: this.form.region,
      status: this.form.status,
      budget: this.form.budget,
      advertiserId: this.form.advertiserId,
    };
    this.run(
      id ? this.http.put(`/api/v1/campaigns/${id}`, payload) : this.http.post('/api/v1/campaigns', payload),
      () => (this.form = blank()),
    );
  }

  remove(kind: string, id: number) {
    this.run(this.http.delete(`/api/v1/${kind}/${id}`), () => {});
  }

  private run(request: Observable<unknown>, reset: () => void) {
    request.subscribe({
      next: () => {
        reset();
        this.message.set('Saved');
        this.load();
      },
      error: this.fail,
    });
  }

  private fail = (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Request failed');
}
