import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface Recommendation {
  id: number | null;
  external_id: string;
  campaign: string;
  metric: string;
  severity: string;
  date: string;
  observed: number;
  expected: number;
  reason: string;
  action: string;
  status: string;
}

@Component({
  selector: 'app-recommendations',
  imports: [FormsModule],
  template: `
    <h2>Optimization Recommendations</h2>
    <div class="toolbar card">
      <select [(ngModel)]="severity">
        <option value="">All severities</option>
        <option value="CRITICAL">CRITICAL</option>
        <option value="HIGH">HIGH</option>
        <option value="MEDIUM">MEDIUM</option>
      </select>
      <select [(ngModel)]="status">
        <option value="">All statuses</option>
        <option value="NEW">NEW</option>
        <option value="READ">READ</option>
        <option value="RESOLVED">RESOLVED</option>
      </select>
      <button (click)="load()">Apply</button>
    </div>
    <p class="status-msg" role="status">{{ message() }}</p>
    @for (r of items(); track $index) {
      <div class="card">
        <div>
          <span class="badge" [class]="r.severity">{{ r.severity }}</span>
          <span class="badge" [class]="r.status" style="margin-left:6px">{{ r.status }}</span>
          <strong style="margin-left:8px">{{ r.campaign }}</strong>
          <small style="margin-left:8px">({{ r.date }})</small>
        </div>
        <p style="margin:6px 0"><strong>Triggering metric:</strong> <code>{{ r.metric }}</code> (observed {{ r.observed }} vs expected {{ r.expected }})</p>
        <p style="margin:6px 0"><strong>Reason:</strong> {{ r.reason }}</p>
        <p style="margin:6px 0"><strong>Suggested action:</strong> {{ r.action }}</p>
      </div>
    } @empty {
      <p>No recommendations for this filter. Load sample data or ingest metrics to generate anomaly-driven recommendations.</p>
    }
  `,
})
export class Recommendations {
  private http = inject(HttpClient);
  items = signal<Recommendation[]>([]);
  message = signal('');
  severity = '';
  status = '';

  ngOnInit() {
    this.load();
  }

  load() {
    const params: Record<string, string> = {};
    if (this.severity) params['severity'] = this.severity;
    if (this.status) params['status'] = this.status;
    this.http.get<Recommendation[]>('/api/v1/recommendations', { params }).subscribe({
      next: (rows) => {
        this.items.set(rows);
        this.message.set('');
      },
      error: (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Failed to load recommendations'),
    });
  }
}
