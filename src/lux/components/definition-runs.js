import {html, css, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {api} from '../api.js';
import {withPublisher} from '../utils/publisher-element.js';
import {errorAlert, loadingPanel} from '../utils/templates.js';
import './run-table.js';

/** The latest runs of one definition. Call load() to refresh. */
@customElement('x-2356682-conflu-0-confluence-publisher-definition-runs')
export class DefinitionRuns extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: String}) definition = '';
  @state() _result = null;
  @state() _error = '';
  _request = 0;

  updated(changed) {
    if (changed.has('definition')) {
      this._result = null;
      this.load();
    }
  }

  load = async () => {
    const request = ++this._request;
    this._error = '';
    try {
      const result = await api.runs({definition: this.definition, limit: 20});
      if (request === this._request) {
        this._result = result;
      }
    } catch (e) {
      if (request === this._request) {
        this._error = e.message;
      }
    }
  };

  render() {
    if (this._error) {
      return errorAlert(this._error, this.load);
    }
    if (!this._result) {
      return loadingPanel();
    }
    if (this._result.total === 0) {
      return html`<p class="text-sm text-text-secondary">
        ${i18n.getMessage('Nothing has been published with this definition yet.')}
      </p>`;
    }
    return html`
      <x-2356682-conflu-0-confluence-publisher-run-table
        hideDefinition
        .runs=${this._result.runs}
      ></x-2356682-conflu-0-confluence-publisher-run-table>
      ${this._result.total > this._result.runs.length
        ? html`<p class="mt-3 text-sm">
            <a class="aiux-link" href=${this.link(`/audit?definition=${this.definition}`)}
              >${i18n.getMessage('See all runs in Audit')}</a
            >
          </p>`
        : nothing}
    `;
  }
}
