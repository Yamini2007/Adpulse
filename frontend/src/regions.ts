import { DecimalPipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import Chart from 'chart.js/auto';
import { DashboardData, Metrics } from './dashboard';

@Component({
  selector: 'app-regions',
  imports: [FormsModule, DecimalPipe],
  template: `
    <h2>Regional Analysis</h2>
    <div class="toolbar card">
      <label>From <input type="date" [(ngModel)]="start"></label>
      <label>To <input type="date" [(ngModel)]="end"></label>
      <button (click)="load()">Apply</button>
    </div>
    <p class="status-msg" role="status">{{ message() }}</p>
    <div class="card"><canvas #chart></canvas></div>
    <table>
      <tr><th>Region</th><th>Impressions</th><th>Clicks</th><th>Conversions</th><th>Cost</th><th>Revenue</th><th>CTR %</th><th>CPC</th><th>ROAS</th></tr>
      @for (row of entries(); track row[0]) {
        <tr>
          <td><strong>{{ row[0] }}</strong></td>
          <td>{{ row[1].impressions | number:'1.0-0' }}</td>
          <td>{{ row[1].clicks | number:'1.0-0' }}</td>
          <td>{{ row[1].conversions | number:'1.0-0' }}</td>
          <td>{{ row[1].cost | number:'1.0-0' }}</td>
          <td>{{ row[1].revenue | number:'1.0-0' }}</td>
          <td>{{ row[1].ctr | number:'1.2-2' }}</td>
          <td>{{ row[1].cpc | number:'1.2-2' }}</td>
          <td>{{ row[1].roas | number:'1.2-2' }}</td>
        </tr>
      } @empty {
        <tr><td colspan="9">No regional data available.</td></tr>
      }
    </table>
  `,
})
export class Regions {
  private http = inject(HttpClient);
  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('chart');
  private chart?: Chart;
  regions = signal<Record<string, Metrics>>({});
  message = signal('');
  start = '';
  end = '';

  entries = () => Object.entries(this.regions());

  ngOnInit() {
    this.load();
  }

  load() {
    const params: Record<string, string> = {};
    if (this.start) params['start'] = this.start;
    if (this.end) params['end'] = this.end;
    this.http.get<DashboardData>('/api/v1/analytics', { params }).subscribe({
      next: (d) => {
        this.regions.set(d.regions);
        this.message.set('');
        this.draw(d.regions);
      },
      error: (e: HttpErrorResponse) => this.message.set(e.error?.detail ?? 'Failed to load regional data'),
    });
  }

  private draw(regions: Record<string, Metrics>) {
    this.chart?.destroy();
    const names = Object.keys(regions);
    this.chart = new Chart(this.canvas().nativeElement, {
      type: 'bar',
      data: {
        labels: names,
        datasets: [
          { label: 'Cost', data: names.map((n) => regions[n].cost), backgroundColor: '#ef4444' },
          { label: 'Revenue', data: names.map((n) => regions[n].revenue), backgroundColor: '#22c55e' },
        ],
      },
    });
  }
}
