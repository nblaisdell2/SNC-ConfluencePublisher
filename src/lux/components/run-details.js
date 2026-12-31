import {html, css, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {api} from '../api.js';
import {withPublisher} from '../utils/publisher-element.js';
import {errorAlert, loadingPanel, statusBadge} from '../utils/templates.js';
import {operationLabel, recordLabel} from '../utils/labels.js';

/** Everything known about one run. Shown in the side panel. */
@customElement('x-2356682-conflu-0-confluence-publisher-run-details')
export class RunDetails extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
    pre {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  `;

  @property({type: String}) runId = '';
  @state() _run = null;
  @state() _error = '';

  firstUpdated() {
    this._load();
  }

  _load = async () => {
    this._error = '';
    try {
      this._run = await api.run(this.runId);
    } catch (e) {
      this._error = e.message;
    }
  };

  _formatPayload(payload) {
    try {
      return JSON.stringify(JSON.parse(payload), null, 2);
    } catch {
      return payload;
    }
  }

  _row(label, value) {
    return value === '' || value === nothing
      ? nothing
      : html`
          <dt class="text-xs font-medium text-text-secondary">${label}</dt>
          <dd class="mb-3 text-sm break-words text-text-primary">${value}</dd>
        `;
  }

  render() {
    if (this._error) {
      return html`<div class="p-4">${errorAlert(this._error, this._load)}</div>`;
    }
    const run = this._run;
    if (!run) {
      return html`<div class="p-4">${loadingPanel()}</div>`;
    }
    return html`
      <div class="flex flex-col gap-4 p-4">
        ${run.error_message
          ? html`<aiux-alert-message
              type=${run.status === 'error' ? 'error' : 'info'}
              message=${run.error_message}
            ></aiux-alert-message>`
          : nothing}
        <dl>
          ${this._row(i18n.getMessage('Status'), statusBadge(run.status))}
          ${this._row(i18n.getMessage('Definition'), run.definition_label)}
          ${this._row(
            i18n.getMessage('Record'),
            run.record.state === 'ok'
              ? html`<a
                  class="aiux-link"
                  href="/${run.source_table}.do?sys_id=${run.source_id}"
                  target="_blank"
                  rel="noopener"
                  >${run.record.label}</a
                >`
              : recordLabel(run.record)
          )}
          ${this._row(i18n.getMessage('Table'), run.source_table)}
          ${this._row(
            i18n.getMessage('Confluence page'),
            run.page_url
              ? html`<a class="aiux-link" href=${run.page_url} target="_blank" rel="noopener"
                  >${i18n.getMessage('Open page {0}', [run.page_id])}</a
                >`
              : run.page_id
          )}
          ${this._row(i18n.getMessage('Page version'), run.version)}
          ${this._row(i18n.getMessage('Operation'), operationLabel(run.operation))}
          ${this._row(i18n.getMessage('Confluence response code'), run.http_status)}
          ${this._row(i18n.getMessage('Automatic retries'), run.retry_count)}
          ${this._row(i18n.getMessage('Next attempt'), run.next_attempt_label)}
          ${this._row(i18n.getMessage('Started'), run.created)}
          ${this._row(i18n.getMessage('Last updated'), run.updated)}
          ${this._row(i18n.getMessage('Started by'), run.sys_created_by)}
        </dl>
        ${run.request_payload
          ? html`<details>
              <summary class="cursor-pointer text-sm font-medium">
                ${i18n.getMessage('Content sent to Confluence')}
              </summary>
              <pre class="mt-2 rounded bg-base-200 p-3 text-xs">${this._formatPayload(run.request_payload)}</pre>
            </details>`
          : nothing}
      </div>
    `;
  }
}
