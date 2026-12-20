import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface AlertRow {
  id: number;
  external_id: string;
  campaign: string;
  metric: string;
  observed: number;
  expected: number;
  severity: string;
  alert_date: string;
  reason: string;
  action: string;
  status: 'NEW' | 'READ' | 'RESOLVED';
  created_at: string;
  read_at: string | null;
  resolved_at: string | null;
}

@Component({
  selector: 'app-alerts',
  imports: [FormsModule],
  template: `
    <h2>Alerts & History</h2>
    <div class="toolbar card">
      <input placeholder="Filter campaign" [(ngModel)]="campaign">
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
      <label>From <input type="date" [(ngModel)]="start"></label>
      <label>To <input type="date" [(ngModel)]="end"></label>
      <button (click)="load()">Filter</button>
    </div>
    <p class="status-msg" role="status">{{ message() }}</p>
    <table>
      <tr>
        <th>Date</th><th>Campaign</th><th>Metric</th><th>Severity</th><th>Status</th>
        <th>Reason & Action</th><th>History</th><th>Actions</th>
      </tr>
      @for (a of alerts(); track a.id) {
        <tr>
          <td>{{ a.alert_date }}</td>
          <td>{{ a.campaign }}</td>
          <td><code>{{ a.metric }}</code> ({{ a.observed }} vs {{ a.expected }})</td>
          <td><span class="badge" [class]="a.severity">{{ a.severity }}</span></td>
          <td><span class="badge" [class]="a.status">{{ a.status }}</span></td>
          <td><div>{{ a.reason }}</div><small>{{ a.action }}</small></td>
          <td>
            <small>
              Created: {{ a.created_at.slice(0, 10) }}
              @if (a.read_at) { <br>Read: {{ a.read_at.slice(0, 10) }} }
              @if (a.resolved_at) { <br>Resolved: {{ a.resolved_at.slice(0, 10) }} }
            </small>
          </td>
          <td>
            @if (a.status === 'NEW') {
              <button class="secondary" (click)="markRead(a.id)">Mark read</button>
            }
            @if (a.status !== 'RESOLVED') {
              <button (click)="resolve(a.id)">Resolve</button>
            }
          </td>
        </tr>
      } @empty {
        <tr><td colspan="8">No alerts match the current filters.</td></tr>
      }
    </table>
  `,
})
export class Alerts {
  private http = inject(HttpClient);
  alerts = signal<AlertRow[]>([]);
  message = signal('');
  campaign = '';
  severity = '';
  status = '';
  start = '';
  end = '';

  ngOnInit() {
    this.load();
  }

  load() {
    const params: Record<string, string> = {};
    if (this.campaign.trim()) params['campaign'] = this.campaign.trim();
    if (this.severity) params['severity'] = this.severity;
    if (this.status) params['status'] = this.status;
    if (this.start) params['start'] = this.start;
    if (this.end) params['end'] = this.end;
    this.http.get<AlertRow[]>('/api/v1/alerts', { params }).subscribe({
      next: (rows) => {
        this.alerts.set(rows);
        this.message.set('');
      },
      error: (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Failed to load alerts'),
    });
  }

  markRead(id: number) {
    this.http.patch(`/api/v1/alerts/${id}/read`, {}).subscribe({
      next: () => this.load(),
      error: (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Failed to mark read'),
    });
  }

  resolve(id: number) {
    this.http.patch(`/api/v1/alerts/${id}/resolve`, {}).subscribe({
      next: () => this.load(),
      error: (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Failed to resolve'),
    });
  }
}
