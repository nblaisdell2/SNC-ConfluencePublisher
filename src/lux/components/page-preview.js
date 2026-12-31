import {html, css, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import '@servicenow/aiux/aiux-components-empty-state-content';
import {api} from '../api.js';
import {withPublisher} from '../utils/publisher-element.js';
import {errorAlert, loadingPanel} from '../utils/templates.js';
import './adf-view.js';
import './record-picker.js';

const DELAY_MS = 500;

/**
 * The page for one record, as it would be published. Set `draft` to preview values that are not
 * saved: source_table, title_template, template_page_id, connection_config and blocks.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-page-preview')
export class PagePreview extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: String}) definition = '';
  @property({type: String}) table = '';
  @property({type: String}) query = '';
  @property({type: Object}) draft = null;
  @property({type: String}) record = '';
  @property({type: String}) recordLabel = '';
  @state() _preview = null;
  @state() _error = '';
  @state() _loading = false;
  _timer = null;
  _request = 0;

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._timer);
    this._request++;
  }

  willUpdate(changed) {
    if (changed.has('table') && changed.get('table')) {
      this.record = '';
      this.recordLabel = '';
      this._preview = null;
    }
  }

  updated(changed) {
    if (changed.has('record')) {
      this._load();
    } else if (changed.has('draft') || changed.has('definition')) {
      clearTimeout(this._timer);
      this._timer = setTimeout(this._load, DELAY_MS);
    }
  }

  _onRecord = e => {
    // The event continues to the page, which may want to keep the choice
    this.record = e.detail.value;
    this.recordLabel = String(e.detail.displayValue);
  };

  _load = async () => {
    clearTimeout(this._timer);
    const request = ++this._request;
    this._error = '';
    if (!this.record) {
      this._preview = null;
      this._loading = false;
      return;
    }
    this._loading = true;
    try {
      const preview = await api.preview({
        ...(this.definition && {definition: this.definition}),
        ...this.draft,
        record: this.record
      });
      if (request === this._request) {
        this._preview = preview;
        this._live.announce(i18n.getMessage('Preview updated'));
      }
    } catch (e) {
      if (request === this._request) {
        this._preview = null;
        this._error = e.message;
      }
    } finally {
      if (request === this._request) {
        this._loading = false;
      }
    }
  };

  _renderPage(preview) {
    return html`
      ${preview.hidden > 0
        ? html`<aiux-alert-message
            type="warning"
            message=${i18n.getMessage(
              'Some data is missing from this preview because you cannot read it. The published page will include it. Hidden values: {0}',
              [this.formatNumber(preview.hidden)]
            )}
          ></aiux-alert-message>`
        : nothing}
      <article
        class="rounded border border-base-300 bg-base-100 p-4 sm:p-8"
        aria-label=${i18n.getMessage('Page preview')}
      >
        <h2 class="mb-4 text-3xl font-bold break-words text-text-primary">
          ${preview.title || i18n.getMessage('No title')}
        </h2>
        ${preview.document.content.length > 0
          ? html`<x-2356682-conflu-0-confluence-publisher-adf-view
              .document=${preview.document}
            ></x-2356682-conflu-0-confluence-publisher-adf-view>`
          : html`<p class="text-sm text-text-secondary">${i18n.getMessage('This page has no content yet.')}</p>`}
      </article>
    `;
  }

  render() {
    return html`
      <div class="flex flex-col gap-4">
        <x-2356682-conflu-0-confluence-publisher-record-picker
          class="max-w-md"
          label=${i18n.getMessage('Preview with this record')}
          .table=${this.table}
          .query=${this.query}
          .value=${this.record}
          .displayValue=${this.recordLabel}
          @publisher:record-picked=${this._onRecord}
        ></x-2356682-conflu-0-confluence-publisher-record-picker>
        ${this._error ? errorAlert(this._error, this._load) : nothing}
        <div aria-busy=${this._loading ? 'true' : 'false'} class="flex flex-col gap-4">
          ${this._preview
            ? this._renderPage(this._preview)
            : this._loading
              ? loadingPanel()
              : this._error
                ? nothing
                : html`<p class="text-sm text-text-secondary">
                    ${i18n.getMessage('Choose a record to see its page.')}
                  </p>`}
        </div>
      </div>
    `;
  }
}
