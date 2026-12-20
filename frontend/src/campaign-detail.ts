import { DecimalPipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import Chart from 'chart.js/auto';
import { DashboardData } from './dashboard';
import { Campaign } from './manage';

@Component({
  selector: 'app-campaign-detail',
  imports: [DecimalPipe, RouterLink],
  template: `
    <p><a routerLink="/manage">&larr; Back to campaigns</a></p>
    <p class="status-msg" role="status">{{ message() }}</p>
    @if (campaign(); as c) {
      <div class="card">
        <h2>{{ c.name }}</h2>
        <p>
          <strong>Advertiser:</strong> {{ c.advertiserName }} &middot;
          <strong>Region:</strong> {{ c.region }} &middot;
          <strong>Status:</strong> {{ c.status }} &middot;
          <strong>Budget:</strong> {{ c.budget }} &middot;
          <strong>External ID:</strong> <code>{{ c.externalId }}</code>
        </p>
      </div>
    }
    <div class="card"><canvas #chart></canvas></div>
    @if (analytics(); as d) {
      <div class="grid">
        <div class="card"><strong>Impressions</strong><div>{{ d.totals.impressions | number:'1.0-0' }}</div></div>
        <div class="card"><strong>Clicks</strong><div>{{ d.totals.clicks | number:'1.0-0' }}</div></div>
        <div class="card"><strong>Cost</strong><div>{{ d.totals.cost | number:'1.0-0' }}</div></div>
        <div class="card"><strong>Revenue</strong><div>{{ d.totals.revenue | number:'1.0-0' }}</div></div>
        <div class="card"><strong>ROAS</strong><div>{{ d.totals.roas | number:'1.2-2' }}</div></div>
      </div>
      <h3>Campaign Alerts</h3>
      @for (a of d.alerts; track $index) {
        <div class="card">
          <span class="badge" [class]="a.severity">{{ a.severity }}</span>
          <strong> {{ a.metric }}</strong> ({{ a.date }}): {{ a.reason }}. {{ a.action }}
        </div>
      } @empty { <p>No anomalies detected for this campaign.</p> }
    }
  `,
})
export class CampaignDetail {
  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);
  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('chart');
  private chart?: Chart;
  campaign = signal<Campaign | null>(null);
  analytics = signal<DashboardData | null>(null);
  message = signal('');

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.http.get<Campaign>(`/api/v1/campaigns/${id}`).subscribe({
      next: (c) => this.campaign.set(c),
      error: (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Campaign not found'),
    });
    this.http.get<DashboardData>(`/api/v1/analytics/campaigns/${id}`).subscribe({
      next: (d) => {
        this.analytics.set(d);
        this.draw(d);
      },
      error: (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Failed to load campaign analytics'),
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
