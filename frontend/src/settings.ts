import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface IntegrationStatus {
  mode: 'mock' | 'live';
  configured: boolean;
  missing_settings: string[];
  live_verified: boolean;
  mongo_enabled: boolean;
  thresholds: {
    cost: number;
    impressions: number;
    cpc: number;
    cpa: number;
    roas: number;
    z_score: number;
    lookback_days: number;
    min_history_days: number;
  };
}

interface IngestionPage {
  items: { received_at: string; records: number }[];
  total: number;
  limit: number;
  offset: number;
}

@Component({
  selector: 'app-settings',
  imports: [FormsModule],
  template: `
    <h2>Integration & Analytics Settings</h2>
    <p class="status-msg" role="status">{{ message() }}</p>
    @if (status(); as s) {
      <div class="card">
        <h3>Google Ads Integration</h3>
        <p><strong>Mode:</strong> <code>{{ s.mode }}</code></p>
        <p><strong>Configured:</strong> {{ s.configured ? 'Yes' : 'No' }}
          @if (s.mode === 'live' && !s.live_verified) { (Live mode is not verified against a real account) }
        </p>
        @if (s.missing_settings.length) {
          <p><strong>Missing environment variables:</strong> {{ s.missing_settings.join(', ') }}</p>
        }
        <p><strong>MongoDB raw ingestion store:</strong> {{ s.mongo_enabled ? 'Enabled' : 'Disabled (SQL fallback)' }}</p>
        <button (click)="syncNow()">Sync Google Ads</button>
      </div>

      <div class="card">
        <h3>Anomaly Detection Thresholds</h3>
        <div class="grid">
          <label>Cost % <input type="number" [(ngModel)]="thresholds.cost" min="1"></label>
          <label>Impressions % <input type="number" [(ngModel)]="thresholds.impressions" min="1"></label>
          <label>CPC % <input type="number" [(ngModel)]="thresholds.cpc" min="1"></label>
          <label>CPA % <input type="number" [(ngModel)]="thresholds.cpa" min="1"></label>
          <label>ROAS % <input type="number" [(ngModel)]="thresholds.roas" min="1"></label>
          <label>Z-Score <input type="number" step="0.1" [(ngModel)]="thresholds.z_score" min="0.5"></label>
        </div>
        <button (click)="saveThresholds()">Save thresholds</button>
      </div>
    }

    <div class="card">
      <h3>Ingestion History</h3>
      @if (ingestions(); as page) {
        <table>
          <tr><th>Received At (UTC)</th><th>Records Processed</th></tr>
          @for (item of page.items; track item.received_at) {
            <tr><td>{{ item.received_at }}</td><td>{{ item.records }}</td></tr>
          } @empty { <tr><td colspan="2">No ingestions recorded yet.</td></tr> }
        </table>
        <div>
          <button class="secondary" [disabled]="offset === 0" (click)="loadIngestions(offset - limit)">Previous</button>
          <span> Showing {{ page.items.length }} of {{ page.total }} </span>
          <button class="secondary" [disabled]="offset + limit >= page.total" (click)="loadIngestions(offset + limit)">Next</button>
        </div>
      }
    </div>
  `,
})
export class Settings {
  private http = inject(HttpClient);
  status = signal<IntegrationStatus | null>(null);
  ingestions = signal<IngestionPage | null>(null);
  message = signal('');
  thresholds = { cost: 40, impressions: 30, cpc: 30, cpa: 30, roas: 25, z_score: 2 };
  limit = 10;
  offset = 0;

  ngOnInit() {
    this.loadStatus();
    this.loadIngestions(0);
  }

  loadStatus() {
    this.http.get<IntegrationStatus>('/api/v1/analytics/integration').subscribe({
      next: (s) => {
        this.status.set(s);
        this.thresholds = { ...s.thresholds };
      },
      error: (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Failed to load integration status'),
    });
  }

  loadIngestions(newOffset: number) {
    this.offset = Math.max(0, newOffset);
    this.http.get<IngestionPage>(`/api/v1/analytics/ingestions?limit=${this.limit}&offset=${this.offset}`).subscribe({
      next: (p) => this.ingestions.set(p),
      error: (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Failed to load ingestion history'),
    });
  }

  saveThresholds() {
    this.http.put('/api/v1/analytics/thresholds', this.thresholds).subscribe({
      next: () => {
        this.message.set('Thresholds updated');
        this.loadStatus();
      },
      error: (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Failed to update thresholds'),
    });
  }

  syncNow() {
    this.message.set('Syncing Google Ads…');
    this.http.post<{ mode: string; processed: number }>('/api/v1/analytics/sync', {}).subscribe({
      next: (r) => {
        this.message.set(`Synced ${r.processed} records (${r.mode} mode)`);
        this.loadIngestions(0);
      },
      error: (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Sync failed'),
    });
  }
}
