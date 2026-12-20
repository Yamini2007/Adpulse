import { DecimalPipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import Chart from 'chart.js/auto';

export interface Metrics {
  impressions: number;
  clicks: number;
  conversions: number;
  cost: number;
  revenue: number;
  ctr: number | null;
  cpc: number | null;
  cpa: number | null;
  roas: number | null;
}

export interface AlertItem {
  id?: number;
  external_id?: string;
  campaign: string;
  metric?: string;
  severity: string;
  reason: string;
  action: string;
  status?: string;
  date?: string;
}

export interface DashboardData {
  totals: Metrics;
  campaigns: Record<string, Metrics>;
  regions: Record<string, Metrics>;
  daily: Record<string, Metrics>;
  alerts: AlertItem[];
}

@Component({
  selector: 'app-dashboard',
  imports: [FormsModule, DecimalPipe, RouterLink],
  template: `
    <h2>Dashboard</h2>
    <div class="toolbar card">
      <label>From <input type="date" [(ngModel)]="start"></label>
      <label>To <input type="date" [(ngModel)]="end"></label>
      <label>Region
        <select [(ngModel)]="region">
          <option value="">All regions</option>
          <option value="North">North</option>
          <option value="South">South</option>
          <option value="East">East</option>
          <option value="West">West</option>
        </select>
      </label>
      <button (click)="load()">Apply</button>
      <button class="secondary" (click)="post('/api/v1/analytics/demo')">Load sample data</button>
      <button class="secondary" (click)="post('/api/v1/analytics/sync')">Sync Google Ads</button>
    </div>
    <p class="status-msg" role="status">{{ message() }}</p>
    <div class="card"><canvas #chart></canvas></div>
    @if (data(); as d) {
      @if (d.totals.impressions) {
        <div class="grid">
          <div class="card"><strong>Cost</strong><div>{{ d.totals.cost | number:'1.0-0' }}</div></div>
          <div class="card"><strong>Revenue</strong><div>{{ d.totals.revenue | number:'1.0-0' }}</div></div>
          <div class="card"><strong>CTR</strong><div>{{ d.totals.ctr | number:'1.2-2' }}%</div></div>
          <div class="card"><strong>CPC</strong><div>{{ d.totals.cpc | number:'1.2-2' }}</div></div>
          <div class="card"><strong>ROAS</strong><div>{{ d.totals.roas | number:'1.2-2' }}</div></div>
        </div>
        <h3>Latest Day Alerts (<a routerLink="/alerts">Manage all alerts</a>)</h3>
        @for (a of d.alerts; track $index) {
          <div class="card">
            <span class="badge" [class]="a.severity">{{ a.severity }}</span>
            <b> {{ a.campaign }}</b>: {{ a.reason }}. {{ a.action }}
          </div>
        } @empty { <p>No anomalies on the latest day.</p> }
        @for (group of [['Campaigns', d.campaigns], ['Regions', d.regions]]; track $index) {
          <h3>{{ group[0] }}</h3>
          <div style="overflow-x:auto">
            <table>
              <tr><th>Name</th><th>Cost</th><th>Revenue</th><th>CTR %</th><th>CPC</th><th>CPA</th><th>ROAS</th></tr>
              @for (row of entries($any(group[1])); track row[0]) {
                <tr>
                  <td>{{ row[0] }}</td>
                  <td>{{ row[1].cost | number:'1.0-0' }}</td>
                  <td>{{ row[1].revenue | number:'1.0-0' }}</td>
                  <td>{{ row[1].ctr | number:'1.2-2' }}</td>
                  <td>{{ row[1].cpc | number:'1.2-2' }}</td>
                  <td>{{ row[1].cpa | number:'1.2-2' }}</td>
                  <td>{{ row[1].roas | number:'1.2-2' }}</td>
                </tr>
              }
            </table>
          </div>
        }
      } @else { <p>No data for this selection. Click "Load sample data" to create sample campaigns and ingest metrics.</p> }
    }
  `,
})
export class Dashboard {
  private http = inject(HttpClient);
  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('chart');
  private chart?: Chart;
  data = signal<DashboardData | null>(null);
  message = signal('');
  start = '';
  end = '';
  region = '';
  entries = (o: Record<string, Metrics>) => Object.entries(o);
  private fail = (e: HttpErrorResponse) =>
    this.message.set(typeof e.error?.detail === 'string' ? e.error.detail : 'Request failed. Is the API running?');

  ngOnInit() {
    this.load();
  }

  load() {
    this.message.set('Loading…');
    const params: Record<string, string> = {};
    if (this.start) params['start'] = this.start;
    if (this.end) params['end'] = this.end;
    if (this.region) params['region'] = this.region;
    this.http.get<DashboardData>('/api/v1/analytics', { params }).subscribe({
      next: (d) => {
        this.data.set(d);
        this.message.set('');
        this.draw(d);
      },
      error: this.fail,
    });
  }

  post(url: string) {
    this.message.set('Working…');
    this.http.post(url, {}).subscribe({
      next: () => this.load(),
      error: this.fail,
    });
  }

  private draw(d: DashboardData) {
    this.chart?.destroy();
    const days = Object.keys(d.daily);
    this.chart = new Chart(this.canvas().nativeElement, {
      type: 'line',
      data: {
        labels: days,
        datasets: [
          { label: 'Cost', data: days.map((x) => d.daily[x].cost), borderColor: '#dc2626' },
          { label: 'Revenue', data: days.map((x) => d.daily[x].revenue), borderColor: '#16a34a' },
        ],
      },
    });
  }
}
