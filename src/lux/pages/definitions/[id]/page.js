import {html, css, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {AIUXElement, decorators} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {navigate} from '@servicenow/aiux/aiux-client';
import '@servicenow/aiux/aiux-components-tabs';
import {api} from '../../../api.js';
import {setDocumentTitle} from '../../../utils/document-title.js';
import {statusLabel} from '../../../utils/labels.js';
import {withPublisher} from '../../../utils/publisher-element.js';
import {
  backLink,
  busyIcon,
  confirmDialog,
  errorAlert,
  loadingPanel,
  pageHeader
} from '../../../utils/templates.js';
import '../../../components/definition-actions.js';
import '../../../components/definition-details.js';
import '../../../components/definition-runs.js';
import '../../../components/matching-records.js';
import '../../../components/page-preview.js';
import '../../../components/publish-progress.js';
import '../../../components/record-picker.js';

const {acl, global} = decorators;

@global(false)
@acl([{roles: ['x_2356682_conflu_0.user']}])
@customElement('x-2356682-conflu-0-confluence-publisher-definition-page')
export default class DefinitionPage extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
      min-height: 100%;
    }
  `;

  static async loader(ctx) {
    return {id: ctx.params.id};
  }

  @state() _definition = null;
  @state() _error = '';
  @state() _tab = 'details';
  @state() _dialog = '';
  @state() _count = null;
  @state() _busy = false;
  @state() _dialogError = '';
  @state() _since = '';
  @state() _record = {value: '', displayValue: ''};
  @state() _testResult = null;
  _loadedId = '';

  updated() {
    // Also runs when a link opens another definition while this page is open
    const id = this.loaderData?.id;
    if (id && id !== this._loadedId) {
      this._loadedId = id;
      this._definition = null;
      this._since = '';
      this._tab = 'details';
      this._record = {value: '', displayValue: ''};
      this._load();
    }
  }

  _load = async () => {
    const id = this._loadedId;
    this._error = '';
    try {
      const definition = await api.definition(id);
      if (id === this._loadedId) {
        this._show(definition);
      }
    } catch (e) {
      if (id === this._loadedId) {
        this._error = e.message;
      }
    }
  };

  _show(definition) {
    this._definition = definition;
    setDocumentTitle(this, i18n.getMessage('{0} - Confluence Publisher', [definition.name]));
  }

  _onSaved = e => this._show(e.detail);
  _onTab = e => {
    this._tab = e.detail.id;
  };
  _onDuplicated = e => navigate(`/definitions/${e.detail.id}`);
  _onDeleted = () => navigate('/definitions');

  _refreshRuns = () => {
    // The tab's content is inside the tab group
    this.renderRoot
      .querySelector('aiux-tab-group')
      ?.renderRoot?.querySelector('x-2356682-conflu-0-confluence-publisher-definition-runs')
      ?.load();
  };

  _onRetried = () => {
    this._refreshRuns();
    this.renderRoot.querySelector('x-2356682-conflu-0-confluence-publisher-publish-progress')?.check();
  };

  // ----- Publish -----

  _openPublish = async () => {
    this._dialog = 'publish';
    this._count = null;
    this._dialogError = '';
    try {
      this._count = await api.matchCount(this._definition.id);
    } catch (e) {
      this._dialogError = e.message;
    }
  };

  _publish = async () => {
    this._busy = true;
    this._dialogError = '';
    try {
      const {count, started} = await api.publish(this._definition.id);
      this._since = started;
      this.notify(i18n.getMessage('Records queued for publishing: {0}', [this.formatNumber(count)]));
      this._closeDialog();
      this._refreshRuns();
    } catch (e) {
      this._dialogError = e.message;
    } finally {
      this._busy = false;
    }
  };

  _openTest = () => {
    this._dialog = 'test';
    this._dialogError = '';
    this._testResult = null;
  };

  _onRecord = e => {
    this._record = {value: e.detail.value, displayValue: String(e.detail.displayValue)};
    this._testResult = null;
  };

  _test = async () => {
    this._busy = true;
    this._dialogError = '';
    this._testResult = null;
    try {
      this._testResult = await api.testPublish(this._definition.id, this._record.value);
      this._refreshRuns();
    } catch (e) {
      this._dialogError = e.message;
    } finally {
      this._busy = false;
    }
  };

  _closeDialog = async () => {
    const dialog = this._dialog;
    this._dialog = '';
    await this.updateComplete;
    this.renderRoot.querySelector(`[data-action="${dialog}"]`)?.focus();
  };

  _onTestClose = e => {
    if (e.target === e.currentTarget) {
      this._closeDialog();
    }
  };

  _renderPublishDialog() {
    const count = this._count;
    const blocked = !count || Boolean(count.problem) || count.count === 0;
    return confirmDialog({
      title: i18n.getMessage('Publish to Confluence'),
      body: html`<div role="status">
        ${!count
          ? this._dialogError
            ? nothing
            : i18n.getMessage('Counting the matching records')
          : count.problem ||
            (count.count === 0
              ? i18n.getMessage('No record matches the condition, so there is nothing to publish.')
              : i18n.getMessage(
                  'Records that will be published to space {0}: {1}. This continues in the background, so you can leave this page.',
                  [this._definition.target_space_key, this.formatNumber(count.count)]
                ))}
      </div>`,
      confirmLabel: i18n.getMessage('Publish'),
      busy: this._busy || blocked,
      error: this._dialogError,
      onConfirm: this._publish,
      onClose: this._closeDialog
    });
  }

  _renderTestResult(result) {
    const ok = result.status === 'success';
    return html`
      <aiux-alert-message
        type=${ok ? 'success' : result.status === 'error' ? 'error' : 'warning'}
        message=${ok
          ? i18n.getMessage('The page was published.')
          : i18n.getMessage('{0}: {1}', [statusLabel(result.status), result.error_message || ''])}
      ></aiux-alert-message>
      ${result.page_url
        ? html`<a class="aiux-link" href=${result.page_url} target="_blank" rel="noopener"
            >${i18n.getMessage('Open the page in Confluence')}</a
          >`
        : nothing}
    `;
  }

  _renderTestDialog() {
    const title = i18n.getMessage('Test with one record');
    return html`
      <aiux-modal open mount-teleports label=${title} @aiux-modal:close=${this._onTestClose}>
        <h2 slot="header" class="text-lg font-semibold">${title}</h2>
        <div class="flex min-h-64 flex-col gap-4 text-sm">
          <p>
            ${i18n.getMessage(
              'Creates or updates the real Confluence page of this record in space {0}. Works even while the definition is inactive.',
              [this._definition.target_space_key]
            )}
          </p>
          <x-2356682-conflu-0-confluence-publisher-record-picker
            label=${i18n.getMessage('Record')}
            .table=${this._definition.source_table}
            .query=${this._definition.condition}
            .value=${this._record.value}
            .displayValue=${this._record.displayValue}
            @publisher:record-picked=${this._onRecord}
          ></x-2356682-conflu-0-confluence-publisher-record-picker>
          ${this._dialogError ? errorAlert(this._dialogError) : nothing}
          <div role="status">${this._testResult ? this._renderTestResult(this._testResult) : nothing}</div>
        </div>
        <div slot="footer" class="flex flex-wrap justify-end gap-2">
          <button type="button" class="aiux-btn" @click=${this._closeDialog}>${i18n.getMessage('Close')}</button>
          <button
            type="button"
            class="aiux-btn aiux-btn-primary"
            ?disabled=${this._busy || !this._record.value}
            @click=${this._test}
          >
            ${busyIcon(this._busy)} ${i18n.getMessage('Publish this record')}
          </button>
        </div>
      </aiux-modal>
    `;
  }

  // ----- Page -----

  _renderActions(definition) {
    return html`
      ${definition.can_edit
        ? html`
            <a class="aiux-btn" href=${this.link(`/designer/${definition.id}`)}
              >${i18n.getMessage('Design page')}</a
            >
            <button
              type="button"
              class="aiux-btn"
              data-action="test"
              aria-haspopup="dialog"
              @click=${this._openTest}
            >
              ${i18n.getMessage('Test')}
            </button>
            <x-2356682-conflu-0-confluence-publisher-definition-actions
              .definition=${definition}
              @publisher:definition-duplicated=${this._onDuplicated}
              @publisher:definition-deleted=${this._onDeleted}
            ></x-2356682-conflu-0-confluence-publisher-definition-actions>
          `
        : nothing}
      <button
        type="button"
        class="aiux-btn aiux-btn-primary"
        data-action="publish"
        aria-haspopup="dialog"
        ?disabled=${!definition.active}
        @click=${this._openPublish}
      >
        ${i18n.getMessage('Publish')}
      </button>
    `;
  }

  _tabs(definition) {
    const panel = content => html`<div style="padding-block: 1rem">${content}</div>`;
    return [
      {
        id: 'details',
        label: i18n.getMessage('Details'),
        content: panel(html`<x-2356682-conflu-0-confluence-publisher-definition-details
          .definition=${definition}
          @publisher:definition-saved=${this._onSaved}
          @publisher:definition-reload=${this._load}
        ></x-2356682-conflu-0-confluence-publisher-definition-details>`)
      },
      {
        id: 'records',
        label: i18n.getMessage('Matching records'),
        // Panels stay in the page, so wait with loading until they are opened
        content: panel(
          this._tab === 'records'
            ? html`<x-2356682-conflu-0-confluence-publisher-matching-records
                .table=${definition.source_table}
                .query=${definition.condition}
              ></x-2356682-conflu-0-confluence-publisher-matching-records>`
            : nothing
        )
      },
      {
        id: 'preview',
        label: i18n.getMessage('Page preview'),
        content: panel(
          this._tab === 'preview'
            ? html`<x-2356682-conflu-0-confluence-publisher-page-preview
                .definition=${definition.id}
                .table=${definition.source_table}
                .query=${definition.condition}
                .record=${this._record.value}
                .recordLabel=${this._record.displayValue}
                @publisher:record-picked=${this._onRecord}
              ></x-2356682-conflu-0-confluence-publisher-page-preview>`
            : nothing
        )
      },
      {
        id: 'runs',
        label: i18n.getMessage('Runs'),
        content: panel(
          this._tab === 'runs'
            ? html`<x-2356682-conflu-0-confluence-publisher-definition-runs
                .definition=${definition.id}
                @publisher:runs-retried=${this._onRetried}
              ></x-2356682-conflu-0-confluence-publisher-definition-runs>`
            : nothing
        )
      }
    ];
  }

  _renderDefinition(definition) {
    return html`
      ${pageHeader({
        title: definition.name,
        description: definition.active
          ? i18n.getMessage('Publishes {0} records to space {1}', [
              definition.source_table_label,
              definition.target_space_key
            ])
          : i18n.getMessage('Inactive. Turn it on under Details to publish.'),
        back: backLink(this.link('/definitions'), i18n.getMessage('Definitions')),
        actions: this._renderActions(definition)
      })}
      <x-2356682-conflu-0-confluence-publisher-publish-progress
        class="mb-4"
        .definition=${definition.id}
        .since=${this._since}
        @publisher:progress-changed=${this._refreshRuns}
        @publisher:progress-finished=${this._refreshRuns}
      ></x-2356682-conflu-0-confluence-publisher-publish-progress>
      <div class="aiux-card min-w-0 bg-base-100 shadow-sm">
        <div class="aiux-card-body p-4">
          <aiux-tab-group
            variant="bordered"
            tablist-label=${i18n.getMessage('Parts of this definition')}
            .activeTab=${this._tab}
            .tabs=${this._tabs(definition)}
            @aiux-tab-group:tab-change=${this._onTab}
          ></aiux-tab-group>
        </div>
      </div>
      ${this._dialog === 'publish' ? this._renderPublishDialog() : nothing}
      ${this._dialog === 'test' ? this._renderTestDialog() : nothing}
    `;
  }

  render() {
    return html`
      <div class="mx-auto max-w-7xl p-4 sm:p-6">
        ${this._error
          ? html`${backLink(this.link('/definitions'), i18n.getMessage('Definitions'))}
            ${errorAlert(this._error, this._load)}`
          : nothing}
        ${this._definition ? this._renderDefinition(this._definition) : this._error ? nothing : loadingPanel()}
      </div>
    `;
  }
}
