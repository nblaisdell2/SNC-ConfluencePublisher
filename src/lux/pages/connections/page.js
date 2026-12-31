import {html, css, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {AIUXElement, decorators} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import '@servicenow/aiux/aiux-components-empty-state-content';
import {api} from '../../api.js';
import {setDocumentTitle} from '../../utils/document-title.js';
import {withPublisher} from '../../utils/publisher-element.js';
import {busyIcon, confirmDialog, errorAlert, loadingPanel, pageHeader} from '../../utils/templates.js';
import {focusFirstError, requiredMessage, selectField, textField} from '../../utils/fields.js';

const {acl, global} = decorators;

const REQUIRED = ['name', 'site_url', 'cloud_id', 'oauth_entity'];

@global(false)
@acl([{roles: ['x_2356682_conflu_0.admin']}])
@customElement('x-2356682-conflu-0-confluence-publisher-connections-page')
export default class ConnectionsPage extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
      min-height: 100%;
    }
  `;

  @state() _connections = null;
  @state() _credentials = [];
  @state() _error = '';
  @state() _editing = null;
  @state() _errors = {};
  @state() _dialogError = '';
  @state() _deleting = null;
  @state() _busy = '';
  @state() _tests = {};
  _trigger = null;

  firstUpdated() {
    setDocumentTitle(this, i18n.getMessage('Connections - Confluence Publisher'));
    this._load();
  }

  _load = async () => {
    this._error = '';
    try {
      const [connections, credentials] = await Promise.all([api.connections(), api.credentials()]);
      this._connections = connections.connections;
      this._credentials = credentials.credentials;
    } catch (e) {
      this._error = e.message;
    }
  };

  _find(e) {
    this._trigger = e.currentTarget;
    return this._connections.find(item => item.id === e.currentTarget.dataset.id);
  }

  _new = e => {
    this._trigger = e.currentTarget;
    this._openEditor({
      name: '',
      site_url: '',
      cloud_id: '',
      oauth_entity: '',
      default_space_key: ''
    });
  };

  _edit = e => this._openEditor({...this._find(e)});

  _openEditor(values) {
    this._errors = {};
    this._dialogError = '';
    this._editing = values;
  }

  _remove = e => {
    this._dialogError = '';
    this._deleting = this._find(e);
  };

  _closeDialog = async () => {
    this._editing = null;
    this._deleting = null;
    await this.updateComplete;
    if (this._trigger?.isConnected) {
      this._trigger.focus();
    } else {
      this.renderRoot.querySelector('[data-new]')?.focus();
    }
  };

  _onEditorClose = e => {
    if (e.target === e.currentTarget) {
      this._closeDialog();
    }
  };

  _onField = (name, value) => {
    this._editing = {...this._editing, [name]: value};
    if (this._errors[name]) {
      this._errors = {...this._errors, [name]: ''};
    }
  };

  _save = async () => {
    const errors = {};
    for (const field of REQUIRED) {
      if (!String(this._editing[field] || '').trim()) {
        errors[field] = requiredMessage();
      }
    }
    if (!errors.site_url && !/^https:\/\//i.test(this._editing.site_url.trim())) {
      errors.site_url = i18n.getMessage('Start the address with https://');
    }
    this._errors = errors;
    if (Object.keys(errors).length > 0) {
      focusFirstError(this, errors);
      return;
    }
    this._busy = 'save';
    this._dialogError = '';
    try {
      const {id} = await api.saveConnection(this._editing);
      this._tests = {...this._tests, [id]: undefined};
      await this._load();
      this.notify(i18n.getMessage('Connection saved'));
      this._closeDialog();
    } catch (e) {
      this._dialogError = e.message;
    } finally {
      this._busy = '';
    }
  };

  _delete = async () => {
    this._busy = 'delete';
    try {
      await api.deleteConnection(this._deleting.id);
      await this._load();
      this.notify(i18n.getMessage('Connection deleted'));
      this._closeDialog();
    } catch (e) {
      this._dialogError = e.message;
    } finally {
      this._busy = '';
    }
  };

  _test = async e => {
    const {id} = e.currentTarget.dataset;
    this._busy = `test-${id}`;
    this._tests = {...this._tests, [id]: undefined};
    let result;
    try {
      result = await api.testConnection(id);
    } catch (error) {
      result = {ok: false, message: error.message};
    }
    this._tests = {...this._tests, [id]: result};
    this._busy = '';
  };

  _renderConnection(item) {
    const test = this._tests[item.id];
    const testing = this._busy === `test-${item.id}`;
    return html`
      <li class="aiux-card bg-base-100 shadow-sm">
        <div class="aiux-card-body gap-3 p-4 sm:p-6">
          <h2 class="aiux-card-title text-base font-medium break-words text-text-primary">${item.name}</h2>
          <dl class="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            ${[
              [i18n.getMessage('Site'), item.site_url],
              [i18n.getMessage('Default space'), item.default_space_key || i18n.getMessage('None')],
              [i18n.getMessage('OAuth credentials'), item.oauth_name || i18n.getMessage('Missing')],
              [i18n.getMessage('Used by definitions'), this.formatNumber(item.definitions)]
            ].map(
              ([label, value]) => html`<div class="min-w-0">
                <dt class="text-xs text-text-secondary">${label}</dt>
                <dd class="break-words">${value}</dd>
              </div>`
            )}
          </dl>
          <div role="status">
            ${test
              ? html`<aiux-alert-message
                  type=${test.ok ? 'success' : 'error'}
                  message=${test.message}
                ></aiux-alert-message>`
              : nothing}
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              class="aiux-btn aiux-btn-sm"
              data-id=${item.id}
              aria-label=${i18n.getMessage('Test {0}', [item.name])}
              ?disabled=${testing}
              @click=${this._test}
            >
              ${busyIcon(testing)} ${i18n.getMessage('Test')}
            </button>
            <button
              type="button"
              class="aiux-btn aiux-btn-sm"
              data-id=${item.id}
              aria-haspopup="dialog"
              aria-label=${i18n.getMessage('Edit {0}', [item.name])}
              @click=${this._edit}
            >
              ${i18n.getMessage('Edit')}
            </button>
            <button
              type="button"
              class="aiux-btn aiux-btn-sm"
              data-id=${item.id}
              aria-haspopup="dialog"
              aria-label=${i18n.getMessage('Delete {0}', [item.name])}
              ?disabled=${item.definitions > 0}
              @click=${this._remove}
            >
              ${i18n.getMessage('Delete')}
            </button>
          </div>
          ${item.definitions > 0
            ? html`<p class="text-xs text-text-secondary">
                ${i18n.getMessage('A connection can be deleted once no definition uses it.')}
              </p>`
            : nothing}
        </div>
      </li>
    `;
  }

  _renderEditor() {
    const values = this._editing;
    const field = (name, label, options = {}) =>
      textField({
        name,
        label,
        value: values[name],
        error: this._errors[name],
        onChange: this._onField,
        ...options
      });
    const title = values.id
      ? i18n.getMessage('Edit connection')
      : i18n.getMessage('New connection');
    return html`
      <aiux-modal
        open
        mount-teleports
        label=${title}
        @aiux-modal:close=${this._onEditorClose}
      >
        <h2 slot="header" class="text-lg font-semibold">${title}</h2>
        <div class="flex flex-col gap-4">
          ${this._dialogError ? errorAlert(this._dialogError) : nothing}
          ${field('name', i18n.getMessage('Name'), {required: true, maxlength: 100})}
          ${field('site_url', i18n.getMessage('Confluence site address'), {
            required: true,
            maxlength: 1024,
            help: i18n.getMessage('The address you use in the browser, such as https://example.atlassian.net')
          })}
          ${field('cloud_id', i18n.getMessage('Cloud ID'), {
            required: true,
            maxlength: 100,
            help: i18n.getMessage('Shown as cloudId when you open /_edge/tenant_info on your Confluence site')
          })}
          ${selectField({
            name: 'oauth_entity',
            label: i18n.getMessage('OAuth credentials'),
            value: values.oauth_entity,
            required: true,
            error: this._errors.oauth_entity,
            placeholder: i18n.getMessage('Choose credentials'),
            help: i18n.getMessage(
              'The Application Registry record that holds the Atlassian client ID and secret. Create it in ServiceNow first.'
            ),
            options: this._credentials.map(item => ({value: item.id, label: item.name})),
            onChange: this._onField
          })}
          ${field('default_space_key', i18n.getMessage('Default space key'), {maxlength: 40})}
        </div>
        <div slot="footer" class="flex flex-wrap justify-end gap-2">
          <button type="button" class="aiux-btn" @click=${this._closeDialog}>
            ${i18n.getMessage('Cancel')}
          </button>
          <button
            type="button"
            class="aiux-btn aiux-btn-primary"
            ?disabled=${this._busy === 'save'}
            @click=${this._save}
          >
            ${busyIcon(this._busy === 'save')} ${i18n.getMessage('Save')}
          </button>
        </div>
      </aiux-modal>
    `;
  }

  _renderList() {
    if (this._connections.length === 0) {
      return html`<div class="h-72">
        <aiux-empty-state-content
          icon="plug"
          heading-text=${i18n.getMessage('No connections yet')}
          body-text=${i18n.getMessage('Add your Confluence site so definitions can publish to it.')}
        ></aiux-empty-state-content>
      </div>`;
    }
    return html`<ul class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      ${this._connections.map(item => this._renderConnection(item))}
    </ul>`;
  }

  render() {
    return html`
      <div class="mx-auto max-w-5xl p-4 sm:p-6">
        ${pageHeader({
          title: i18n.getMessage('Connections'),
          description: i18n.getMessage('Confluence sites that definitions can publish to.'),
          actions: html`<button
            type="button"
            class="aiux-btn aiux-btn-primary"
            aria-haspopup="dialog"
            data-new
            @click=${this._new}
          >
            ${i18n.getMessage('New connection')}
          </button>`
        })}
        ${this._error ? errorAlert(this._error, this._load) : nothing}
        ${this._connections ? this._renderList() : this._error ? nothing : loadingPanel()}
        ${this._editing ? this._renderEditor() : nothing}
        ${this._deleting
          ? confirmDialog({
              title: i18n.getMessage('Delete connection'),
              body: html`<p>
                ${i18n.getMessage('Delete "{0}"? This cannot be undone.', [this._deleting.name])}
              </p>`,
              confirmLabel: i18n.getMessage('Delete'),
              danger: true,
              busy: this._busy === 'delete',
              error: this._dialogError,
              onConfirm: this._delete,
              onClose: this._closeDialog
            })
          : nothing}
      </div>
    `;
  }
}
