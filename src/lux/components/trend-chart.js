import {html, css} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import '@servicenow/aiux/aiux-components-visualizations-axis';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {withPublisher} from '../utils/publisher-element.js';

/** Runs per day by outcome, as a stacked chart and as a table. */
@customElement('x-2356682-conflu-0-confluence-publisher-trend-chart')
export class TrendChart extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
    /* The chart takes its series colors from these, in order */
    .chart {
      height: 18rem;
      --datavis-qualitative-0: var(--color-success);
      --datavis-qualitative-1: var(--color-error);
      --datavis-qualitative-2: var(--color-neutral);
      --datavis-qualitative-3: var(--color-info);
    }
  `;

  @property({type: Array}) trend = [];
  _data = null;

  willUpdate(changed) {
    if (changed.has('trend')) {
      this._data = this._buildData();
    }
  }

  get _series() {
    return [
      {id: 'success', label: i18n.getMessage('Success')},
      {id: 'error', label: i18n.getMessage('Failed')},
      {id: 'skipped', label: i18n.getMessage('Skipped')},
      {id: 'waiting', label: i18n.getMessage('Waiting')}
    ];
  }

  _formatDay(day) {
    // The day is already in the user's time zone
    return new Intl.DateTimeFormat(this.locale, {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC'
    }).format(new Date(`${day}T00:00:00Z`));
  }

  _buildData() {
    const series = this._series;
    const metric = (label, order) => ({
      type: 'numerical',
      meaning: 'metric',
      order,
      dataShape: 'single',
      groupedBy: ['day'],
      label
    });
    return {
      metadata: {
        columns: {
          day: {
            type: 'categorical',
            meaning: 'dimension',
            order: 0,
            label: i18n.getMessage('Day'),
            elements: this.trend.map(item => ({id: item.day, label: this._formatDay(item.day)}))
          },
          status: {
            type: 'categorical',
            meaning: 'dimension',
            order: 1,
            label: i18n.getMessage('Status'),
            elements: series
          },
          runs: {...metric(i18n.getMessage('Runs'), 2), groupedBy: ['day', 'status']}
        }
      },
      data: this.trend.flatMap(item =>
        series.map(({id}) => [item.day, id, String(item[id])])
      ),
      rendering: {
        columns: {
          day: {role: 'grouping'},
          status: {role: 'grouping'},
          runs: {role: 'value'}
        }
      },
      interactions: {}
    };
  }

  render() {
    return html`
      <div class="chart">
        <aiux-visualizations-axis
          type="column"
          .data=${this._data}
          .axes=${{
            xAxis: {column: 'day'},
            yAxis: [{columns: ['runs']}],
            stacking: {column: 'status'}
          }}
          .legend=${{visible: true, position: 'bottom'}}
          .tooltip=${{enabled: true}}
        ></aiux-visualizations-axis>
      </div>
      <details class="mt-2">
        <summary class="cursor-pointer text-sm">${i18n.getMessage('Show as a table')}</summary>
        <div class="overflow-x-auto">
          <table class="aiux-table aiux-table-sm">
            <caption class="sr-only">
              ${i18n.getMessage('Publish runs per day')}
            </caption>
            <thead>
              <tr>
                <th scope="col">${i18n.getMessage('Day')}</th>
                ${this._series.map(item => html`<th scope="col">${item.label}</th>`)}
              </tr>
            </thead>
            <tbody>
              ${this.trend.map(
                item => html`<tr>
                  <th scope="row">${this._formatDay(item.day)}</th>
                  ${this._series.map(({id}) => html`<td>${this.formatNumber(item[id])}</td>`)}
                </tr>`
              )}
            </tbody>
          </table>
        </div>
      </details>
    `;
  }
}
