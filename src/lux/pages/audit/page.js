import {html, css, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {AIUXElement, decorators} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import '@servicenow/aiux/aiux-components-control';
import '@servicenow/aiux/aiux-components-date-range-picker';
import '@servicenow/aiux/aiux-components-empty-state-content';
import {api} from '../../api.js';
import {setDocumentTitle} from '../../utils/document-title.js';
import {withPublisher} from '../../utils/publisher-element.js';
import {errorAlert, loadingPanel, pageHeader} from '../../utils/templates.js';
import {FIELD_LAYOUT, selectField} from '../../utils/fields.js';
import {statusLabel} from '../../utils/labels.js';
import '../../components/run-table.js';
import '../../components/record-picker.js';
import '../../components/publish-progress.js';

const {acl, global} = decorators;

const STATUSES = ['success', 'error', 'skipped', 'queued', 'in_progress'];
const PAGE_SIZE = 25;
const NO_FILTERS = {
  status: '',
  definition: '',
  table: '',
  record: '',
  recordLabel: '',
  page: '',
  from: '',
  to: ''
};

@global(false)
@acl([{roles: ['x_2356682_conflu_0.user']}])
@customElement('x-2356682-conflu-0-confluence-publisher-audit-page')
export default class AuditPage extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
      min-height: 100%;
    }
  `;

  /** Other pages link here with filters in the address. */
  static async loader(ctx) {
    const {status = '', definition = '', table = '', record = '', page = ''} = ctx.query || {};
    return {filters: {status, definition, table, record, page}};
  }

  @state() _filters = NO_FILTERS;
  @state() _definitions = [];
  @state() _result = null;
  @state() _error = '';
  @state() _loading = false;
  _offset = 0;
  _request = 0;
  _applied = null;

  firstUpdated() {
    setDocumentTitle(this, i18n.getMessage('Audit - Confluence Publisher'));
    api.definitions().then(
      result => {
        this._definitions = result.definitions;
      },
      e => {
        this._error = e.message;
      }
    );
  }

  updated() {
    // Also runs when a link changes the filters while this page is open
    if (this._applied !== this.loaderData) {
      this._applied = this.loaderData;
      this._setFilters({...NO_FILTERS, ...this.loaderData?.filters});
    }
  }

  _setFilters(changes) {
    this._filters = {...this._filters, ...changes};
    this._load(0);
  }

  async _load(offset = this._offset) {
    const request = ++this._request;
    this._loading = true;
    this._error = '';
    const filters = {...this._filters};
    delete filters.recordLabel;
    try {
      const result = await api.runs({...filters, limit: PAGE_SIZE, offset});
      if (request === this._request) {
        this._result = result;
        this._offset = offset;
        this._live.announce(i18n.getMessage('Runs found: {0}', [this.formatNumber(result.total)]));
      }
    } catch (e) {
      if (request === this._request) {
        this._error = e.message;
      }
    } finally {
      if (request === this._request) {
        this._loading = false;
      }
    }
  }

  _reload = () => this._load();
  _onFilter = (name, value) => this._setFilters({[name]: value});
  _onTable = e => this._setFilters({table: e.detail.value || '', record: '', recordLabel: ''});
  _onRecord = e =>
    this._setFilters({record: e.detail.value, recordLabel: String(e.detail.displayValue)});
  _onDates = e => this._setFilters({from: e.detail.start, to: e.detail.end});
  _onClearDates = () => this._setFilters({from: '', to: ''});
  _onClear = () => this._setFilters(NO_FILTERS);
  _previous = () => this._load(Math.max(this._offset - PAGE_SIZE, 0));
  _next = () => this._load(this._offset + PAGE_SIZE);
  _onRetried = () => {
    this._load();
    this.renderRoot.querySelector('x-2356682-conflu-0-confluence-publisher-publish-progress')?.check();
  };

  _renderFilters() {
    const filters = this._filters;
    return html`
      <section
        class="aiux-card bg-base-100 shadow-sm"
        aria-label=${i18n.getMessage('Filters')}
      >
        <div class="aiux-card-body gap-4 p-4">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <aiux-control-tablename-connected
              .fieldLayout=${FIELD_LAYOUT}
              name="table"
              label=${i18n.getMessage('Table')}
              .value=${filters.table}
              .dictionaryAttributes=${{canRead: true}}
              @AIUX_CONTROL_TABLENAME_CONNECTED#VALUE_CHANGED=${this._onTable}
            ></aiux-control-tablename-connected>
            <x-2356682-conflu-0-confluence-publisher-record-picker
              label=${i18n.getMessage('Record')}
              .table=${filters.table}
              .value=${filters.record}
              .displayValue=${filters.recordLabel}
              @publisher:record-picked=${this._onRecord}
            ></x-2356682-conflu-0-confluence-publisher-record-picker>
            ${selectField({
              name: 'definition',
              label: i18n.getMessage('Definition'),
              value: filters.definition,
              placeholder: i18n.getMessage('All definitions'),
              options: this._definitions.map(item => ({value: item.id, label: item.name})),
              onChange: this._onFilter
            })}
            ${selectField({
              name: 'status',
              label: i18n.getMessage('Status'),
              value: filters.status,
              placeholder: i18n.getMessage('All statuses'),
              options: STATUSES.map(value => ({value, label: statusLabel(value)})),
              onChange: this._onFilter
            })}
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <aiux-date-range-picker
              default-label=${i18n.getMessage('Any date')}
              .start=${filters.from}
              .end=${filters.to}
              @date-filter-apply=${this._onDates}
              @date-filter-clear=${this._onClearDates}
            ></aiux-date-range-picker>
            <button type="button" class="aiux-btn aiux-btn-ghost" @click=${this._onClear}>
              ${i18n.getMessage('Clear filters')}
            </button>
          </div>
        </div>
      </section>
    `;
  }

  _renderResult(result) {
    if (result.runs.length === 0) {
      return html`<div class="h-64">
        <aiux-empty-state-content
          icon="magnifying-glass"
          heading-text=${i18n.getMessage('No runs found')}
          body-text=${i18n.getMessage('Publish a definition, or change the filters above.')}
        ></aiux-empty-state-content>
      </div>`;
    }
    const last = result.offset + result.runs.length;
    return html`
      <x-2356682-conflu-0-confluence-publisher-run-table
        .runs=${result.runs}
        @publisher:runs-retried=${this._onRetried}
      ></x-2356682-conflu-0-confluence-publisher-run-table>
      <nav
        class="mt-4 flex flex-wrap items-center justify-between gap-3"
        aria-label=${i18n.getMessage('Pages of runs')}
      >
        <p class="text-sm text-text-secondary">
          ${i18n.getMessage(
            '{0} to {1} of {2}',
            [result.offset + 1, last, result.total].map(value => this.formatNumber(value))
          )}
        </p>
        <div class="flex gap-2">
          <button
            type="button"
            class="aiux-btn aiux-btn-sm"
            ?disabled=${this._loading || result.offset === 0}
            @click=${this._previous}
          >
            ${i18n.getMessage('Previous')}
          </button>
          <button
            type="button"
            class="aiux-btn aiux-btn-sm"
            ?disabled=${this._loading || last >= result.total}
            @click=${this._next}
          >
            ${i18n.getMessage('Next')}
          </button>
        </div>
      </nav>
    `;
  }

  render() {
    return html`
      <div class="mx-auto flex max-w-7xl flex-col gap-4 p-4 sm:p-6">
        ${pageHeader({
          title: i18n.getMessage('Audit'),
          description: i18n.getMessage(
            'Every attempt to publish a record. Choose a table and a record to see its Confluence pages.'
          )
        })}
        ${this._renderFilters()}
        <x-2356682-conflu-0-confluence-publisher-publish-progress
          @publisher:progress-changed=${this._reload}
          @publisher:progress-finished=${this._reload}
        ></x-2356682-conflu-0-confluence-publisher-publish-progress>
        ${this._error ? errorAlert(this._error, this._reload) : nothing}
        <section
          class="aiux-card min-w-0 bg-base-100 shadow-sm"
          aria-label=${i18n.getMessage('Runs')}
          aria-busy=${this._loading ? 'true' : 'false'}
        >
          <div class="aiux-card-body p-4">
            ${this._result ? this._renderResult(this._result) : this._error ? nothing : loadingPanel()}
          </div>
        </section>
      </div>
    `;
  }
}
