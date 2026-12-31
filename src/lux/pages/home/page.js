import {html, css, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {AIUXElement, decorators} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import '@servicenow/aiux/aiux-components-empty-state-content';
import {api} from '../../api.js';
import {setDocumentTitle} from '../../utils/document-title.js';
import {withPublisher} from '../../utils/publisher-element.js';
import {errorAlert, loadingPanel, pageHeader} from '../../utils/templates.js';
import {problemLabel} from '../../utils/labels.js';
import '../../components/trend-chart.js';
import '../../components/run-table.js';
import '../../components/publish-progress.js';

const {acl, global} = decorators;

const PERIODS = [7, 30, 90];

// Not global, so it can't become /home for other AIUX apps.
@global(false)
@acl([{roles: ['x_2356682_conflu_0.user']}])
@customElement('x-2356682-conflu-0-confluence-publisher-home-page')
export default class HomePage extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
      min-height: 100%;
    }
  `;

  @state() _days = 30;
  @state() _data = null;
  @state() _error = '';
  _request = 0;

  firstUpdated() {
    setDocumentTitle(this, i18n.getMessage('Overview - Confluence Publisher'));
    this._load();
  }

  _load = async () => {
    const request = ++this._request;
    this._error = '';
    try {
      const data = await api.overview(this._days);
      if (request === this._request) {
        this._data = data;
      }
    } catch (e) {
      if (request === this._request) {
        this._error = e.message;
      }
    }
  };

  _onPeriod = e => {
    this._days = Number(e.target.value);
    this._load();
  };

  _onRetried = () => {
    this._load();
    this.renderRoot.querySelector('x-2356682-conflu-0-confluence-publisher-publish-progress')?.check();
  };

  _stat(label, value, detail, path) {
    return html`
      <div class="aiux-card bg-base-100 shadow-sm">
        <div class="aiux-card-body gap-1 p-4">
          <p class="text-sm text-text-secondary">
            ${path ? html`<a class="aiux-link" href=${this.link(path)}>${label}</a>` : label}
          </p>
          <p class="text-2xl font-bold text-text-primary">${value}</p>
          <p class="text-xs text-text-secondary">${detail}</p>
        </div>
      </div>
    `;
  }

  _renderStats(data) {
    const finished = data.by_status.success + data.by_status.error;
    const rate = finished
      ? new Intl.NumberFormat(this.locale, {style: 'percent', maximumFractionDigits: 1}).format(
          data.by_status.success / finished
        )
      : i18n.getMessage('No data');
    const period = i18n.getMessage('Last {0} days', [String(data.days)]);
    return html`
      <section
        class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
        aria-label=${i18n.getMessage('Key figures')}
      >
        ${this._stat(
          i18n.getMessage('Definitions'),
          this.formatNumber(data.definitions),
          i18n.getMessage('{0} active', [this.formatNumber(data.active_definitions)]),
          '/definitions'
        )}
        ${this._stat(
          i18n.getMessage('Confluence pages'),
          this.formatNumber(data.pages),
          i18n.getMessage('Linked to a record')
        )}
        ${this._stat(i18n.getMessage('Runs'), this.formatNumber(data.runs), period, '/audit')}
        ${this._stat(
          i18n.getMessage('Success rate'),
          rate,
          i18n.getMessage('{0} failed', [this.formatNumber(data.by_status.error)]),
          '/audit?status=error'
        )}
        ${this._stat(
          i18n.getMessage('Waiting'),
          this.formatNumber(data.waiting),
          i18n.getMessage('Queued or in progress now'),
          '/audit?status=queued'
        )}
      </section>
    `;
  }

  _card(title, content) {
    return html`
      <section class="aiux-card min-w-0 bg-base-100 shadow-sm">
        <div class="aiux-card-body p-4 sm:p-6">
          <h2 class="aiux-card-title text-base font-medium text-text-primary">${title}</h2>
          ${content}
        </div>
      </section>
    `;
  }

  _renderContent(data) {
    if (data.definitions === 0) {
      return html`
        <div class="h-72">
          <aiux-empty-state-content
            icon="document-plus"
            heading-text=${i18n.getMessage('Nothing to publish yet')}
            body-text=${this.isAdmin
              ? i18n.getMessage('Create a definition to choose which records become Confluence pages.')
              : i18n.getMessage('An app admin needs to create a definition first.')}
            ?show-action=${this.isAdmin}
          >
            ${this.isAdmin
              ? html`<a slot="action" class="aiux-btn aiux-btn-primary" href=${this.link('/definitions/new')}
                  >${i18n.getMessage('New definition')}</a
                >`
              : nothing}
          </aiux-empty-state-content>
        </div>
      `;
    }
    return html`
      <div class="flex flex-col gap-6">
        ${this._renderStats(data)}
        <x-2356682-conflu-0-confluence-publisher-publish-progress
          @publisher:progress-finished=${this._load}
        ></x-2356682-conflu-0-confluence-publisher-publish-progress>
        ${data.truncated
          ? html`<aiux-alert-message
              type="info"
              message=${i18n.getMessage('Only the newest {0} runs are counted here.', [
                this.formatNumber(data.runs)
              ])}
            ></aiux-alert-message>`
          : nothing}
        ${this._card(
          i18n.getMessage('Runs per day'),
          data.runs
            ? html`<x-2356682-conflu-0-confluence-publisher-trend-chart .trend=${data.trend}></x-2356682-conflu-0-confluence-publisher-trend-chart>`
            : html`<p class="text-sm text-text-secondary">
                ${i18n.getMessage('No runs in this period.')}
              </p>`
        )}
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
          ${this._card(
            i18n.getMessage('Needs attention'),
            data.attention.length
              ? html`<ul class="flex flex-col gap-3">
                  ${data.attention.map(
                    item => html`<li class="text-sm break-words">
                      <a class="aiux-link" href=${this.link(`/definitions/${item.id}`)}>${item.name}</a>
                      <span class="block text-text-secondary">${problemLabel(item.problem)}</span>
                    </li>`
                  )}
                </ul>`
              : html`<p class="text-sm text-text-secondary">
                  ${i18n.getMessage('Every definition is ready to publish.')}
                </p>`
          )}
          ${this._card(
            i18n.getMessage('Most used definitions'),
            data.most_used.length
              ? html`<ol class="flex flex-col gap-3">
                  ${data.most_used.map(
                    item => html`<li class="flex justify-between gap-4 text-sm">
                      <a class="aiux-link min-w-0 break-words" href=${this.link(`/definitions/${item.id}`)}
                        >${item.name}</a
                      >
                      <span class="whitespace-nowrap"
                        >${i18n.getMessage('Runs: {0}', [this.formatNumber(item.runs)])}</span
                      >
                    </li>`
                  )}
                </ol>`
              : html`<p class="text-sm text-text-secondary">
                  ${i18n.getMessage('No runs in this period.')}
                </p>`
          )}
        </div>
        ${this._card(
          i18n.getMessage('Recent failures'),
          data.failures.length
            ? html`<x-2356682-conflu-0-confluence-publisher-run-table
                .runs=${data.failures}
                @publisher:runs-retried=${this._onRetried}
              ></x-2356682-conflu-0-confluence-publisher-run-table>`
            : html`<p class="text-sm text-text-secondary">${i18n.getMessage('No failed runs.')}</p>`
        )}
      </div>
    `;
  }

  render() {
    return html`
      <div class="mx-auto max-w-7xl p-4 sm:p-6">
        ${pageHeader({
          title: i18n.getMessage('Overview'),
          description: i18n.getMessage('ServiceNow records published to Confluence.'),
          actions: html`<label class="flex items-center gap-2 text-sm">
            ${i18n.getMessage('Period')}
            <select class="aiux-select w-auto" @change=${this._onPeriod}>
              ${PERIODS.map(
                days => html`<option value=${days} ?selected=${days === this._days}>
                  ${i18n.getMessage('Last {0} days', [String(days)])}
                </option>`
              )}
            </select>
          </label>`
        })}
        ${this._error ? errorAlert(this._error, this._load) : nothing}
        ${this._data ? this._renderContent(this._data) : this._error ? nothing : loadingPanel()}
      </div>
    `;
  }
}
