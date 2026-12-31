import {html, css, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {repeat} from 'lit/directives/repeat.js';
import {AIUXElement, openSidePanel} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {api} from '../api.js';
import {withPublisher} from '../utils/publisher-element.js';
import {busyIcon, statusBadge} from '../utils/templates.js';
import {recordLabel} from '../utils/labels.js';
import './run-details.js';

/**
 * Publish runs with details and retry. Fires publisher:runs-retried with the retry result.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-run-table')
export class RunTable extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: Array}) runs = [];
  @property({type: Boolean}) hideDefinition = false;
  @state() _selected = new Set();
  @state() _retrying = false;

  willUpdate(changed) {
    if (changed.has('runs')) {
      const available = new Set(this._retryable.map(run => run.id));
      this._selected = new Set([...this._selected].filter(id => available.has(id)));
    }
  }

  get _retryable() {
    return this.runs.filter(run => run.status === 'error' && !run.custom_content);
  }

  _toggle = e => {
    const selected = new Set(this._selected);
    if (e.target.checked) {
      selected.add(e.target.value);
    } else {
      selected.delete(e.target.value);
    }
    this._selected = selected;
  };

  _toggleAll = e => {
    this._selected = new Set(e.target.checked ? this._retryable.map(run => run.id) : []);
  };

  _open = e => {
    const runId = e.currentTarget.dataset.id;
    openSidePanel({
      title: i18n.getMessage('Run details'),
      width: 'clamp(300px, calc(100vw - 16px), 560px)',
      content: () => html`<x-2356682-conflu-0-confluence-publisher-run-details .runId=${runId}></x-2356682-conflu-0-confluence-publisher-run-details>`
    });
  };

  _retry = async () => {
    this._retrying = true;
    try {
      const result = await api.retryRuns([...this._selected]);
      if (result.queued > 0) {
        this.notify(i18n.getMessage('Runs queued again: {0}', [String(result.queued)]));
      }
      if (result.refused.length > 0) {
        this.notify(
          i18n.getMessage('Runs that could not be retried: {0}. {1}', [
            String(result.refused.length),
            result.refused[0].reason
          ]),
          'warning'
        );
      }
      this._selected = new Set();
      this.dispatchEvent(
        new CustomEvent('publisher:runs-retried', {detail: result, bubbles: true, composed: true})
      );
    } catch (e) {
      this.notify(e.message, 'error');
    } finally {
      this._retrying = false;
    }
  };

  _renderRow(run, canRetry) {
    const name = recordLabel(run.record);
    return html`
      <tr>
        ${canRetry
          ? html`<td>
              ${run.status === 'error' && !run.custom_content
                ? html`<input
                    type="checkbox"
                    class="aiux-checkbox aiux-checkbox-sm"
                    aria-label=${i18n.getMessage('Select the failed run for {0}', [name])}
                    .value=${run.id}
                    .checked=${this._selected.has(run.id)}
                    @change=${this._toggle}
                  />`
                : nothing}
            </td>`
          : nothing}
        <td class="whitespace-nowrap">${run.created}</td>
        <td>${statusBadge(run.status)}</td>
        <td class="min-w-40 break-words">${name}</td>
        ${this.hideDefinition
          ? nothing
          : html`<td class="min-w-40 break-words">${run.definition_label}</td>`}
        <td class="max-w-80 min-w-48 break-words">
          ${run.page_url
            ? html`<a class="aiux-link" href=${run.page_url} target="_blank" rel="noopener"
                >${i18n.getMessage('Open page {0}', [run.page_id])}</a
              >`
            : html`<span class="line-clamp-2">${run.error_message}</span>`}
        </td>
        <td>
          <button
            type="button"
            class="aiux-btn aiux-btn-sm"
            data-id=${run.id}
            aria-label=${i18n.getMessage('Details of the run for {0}', [name])}
            @click=${this._open}
          >
            ${i18n.getMessage('Details')}
          </button>
        </td>
      </tr>
    `;
  }

  render() {
    const retryable = this._retryable;
    const canRetry = retryable.length > 0;
    return html`
      ${canRetry
        ? html`<div class="mb-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              class="aiux-btn aiux-btn-sm aiux-btn-primary"
              ?disabled=${this._selected.size === 0 || this._retrying}
              @click=${this._retry}
            >
              ${busyIcon(this._retrying)} ${i18n.getMessage('Retry selected')}
            </button>
            <span role="status" class="text-sm text-text-secondary"
              >${i18n.getMessage('{0} selected', [String(this._selected.size)])}</span
            >
          </div>`
        : nothing}
      <div class="overflow-x-auto">
        <table class="aiux-table aiux-table-sm">
          <caption class="sr-only">
            ${i18n.getMessage('Publish runs, newest first')}
          </caption>
          <thead>
            <tr>
              ${canRetry
                ? html`<th scope="col">
                    <input
                      type="checkbox"
                      class="aiux-checkbox aiux-checkbox-sm"
                      aria-label=${i18n.getMessage('Select all failed runs on this page')}
                      .checked=${this._selected.size === retryable.length}
                      @change=${this._toggleAll}
                    />
                  </th>`
                : nothing}
              <th scope="col">${i18n.getMessage('Started')}</th>
              <th scope="col">${i18n.getMessage('Status')}</th>
              <th scope="col">${i18n.getMessage('Record')}</th>
              ${this.hideDefinition
                ? nothing
                : html`<th scope="col">${i18n.getMessage('Definition')}</th>`}
              <th scope="col">${i18n.getMessage('Page or problem')}</th>
              <th scope="col"><span class="sr-only">${i18n.getMessage('Actions')}</span></th>
            </tr>
          </thead>
          <tbody>
            ${repeat(
              this.runs,
              run => run.id,
              run => this._renderRow(run, canRetry)
            )}
          </tbody>
        </table>
      </div>
    `;
  }
}
