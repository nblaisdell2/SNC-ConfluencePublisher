import {html, css, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {repeat} from 'lit/directives/repeat.js';
import {AIUXElement, decorators} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {navigate} from '@servicenow/aiux/aiux-client';
import '@servicenow/aiux/aiux-components-empty-state-content';
import {api} from '../../api.js';
import {setDocumentTitle} from '../../utils/document-title.js';
import {selectField} from '../../utils/fields.js';
import {problemLabel} from '../../utils/labels.js';
import {withPublisher} from '../../utils/publisher-element.js';
import {errorAlert, loadingPanel, pageHeader} from '../../utils/templates.js';
import '../../components/definition-actions.js';

const {acl, global} = decorators;

@global(false)
@acl([{roles: ['x_2356682_conflu_0.user']}])
@customElement('x-2356682-conflu-0-confluence-publisher-definitions-page')
export default class DefinitionsPage extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
      min-height: 100%;
    }
  `;

  @state() _definitions = null;
  @state() _error = '';
  @state() _search = '';
  @state() _show = '';

  firstUpdated() {
    setDocumentTitle(i18n.getMessage('Definitions - Confluence Publisher'));
    this._load();
  }

  _load = async () => {
    this._error = '';
    try {
      this._definitions = (await api.definitions()).definitions;
    } catch (e) {
      this._error = e.message;
    }
  };

  get _visible() {
    const fold = text => text.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase(this.locale);
    const search = fold(this._search.trim());
    return this._definitions.filter(item => {
      const matches = [item.name, item.source_table_label, item.source_table, item.space].some(text =>
        fold(text).includes(search)
      );
      const shown = {
        active: item.active,
        inactive: !item.active,
        attention: item.problems.length > 0
      };
      return matches && (!this._show || shown[this._show]);
    });
  }

  _onSearch = e => {
    this._search = e.target.value;
  };

  _onShow = (name, value) => {
    this._show = value;
  };

  _onDuplicated = e => navigate(`/definitions/${e.detail.id}`);

  _onDeleted = async () => {
    // The button that had the focus is gone
    this.renderRoot.querySelector('#search')?.focus();
    await this._load();
  };

  _renderFilters(count) {
    return html`
      <div class="flex flex-wrap items-end gap-4">
        <div class="flex min-w-0 flex-1 basis-64 flex-col gap-1">
          <label class="text-sm font-medium text-text-primary" for="search"
            >${i18n.getMessage('Search')}</label
          >
          <input
            id="search"
            type="search"
            class="aiux-input w-full"
            autocomplete="off"
            .value=${this._search}
            @input=${this._onSearch}
          />
        </div>
        <div class="flex-1 basis-48">
          ${selectField({
            name: 'show',
            label: i18n.getMessage('Show'),
            value: this._show,
            placeholder: i18n.getMessage('All definitions'),
            options: [
              {value: 'active', label: i18n.getMessage('Active')},
              {value: 'inactive', label: i18n.getMessage('Inactive')},
              {value: 'attention', label: i18n.getMessage('Needs attention')}
            ],
            onChange: this._onShow
          })}
        </div>
      </div>
      <p role="status" class="text-sm text-text-secondary">
        ${i18n.getMessage('Definitions found: {0}', [this.formatNumber(count)])}
      </p>
    `;
  }

  _renderRow(item) {
    return html`
      <tr>
        <th scope="row" class="min-w-48 font-medium break-words">
          <a class="aiux-link" href=${this.link(`/definitions/${item.id}`)}>${item.name}</a>
          ${item.problems.length > 0
            ? html`<ul class="mt-1 text-xs font-normal text-text-secondary">
                ${item.problems.map(problem => html`<li>${problemLabel(problem)}</li>`)}
              </ul>`
            : nothing}
        </th>
        <td class="min-w-32 break-words">${item.source_table_label}</td>
        <td>${item.space}</td>
        <td>
          <span
            class="aiux-badge aiux-badge-sm aiux-badge-soft ${item.active
              ? 'aiux-badge-success'
              : 'aiux-badge-neutral'}"
            >${item.active ? i18n.getMessage('Active') : i18n.getMessage('Inactive')}</span
          >
        </td>
        <td class="text-end">${this.formatNumber(item.pages)}</td>
        ${this.isAdmin
          ? html`<td>
              <x-2356682-conflu-0-confluence-publisher-definition-actions
                small
                .definition=${item}
                @publisher:definition-duplicated=${this._onDuplicated}
                @publisher:definition-deleted=${this._onDeleted}
              ></x-2356682-conflu-0-confluence-publisher-definition-actions>
            </td>`
          : nothing}
      </tr>
    `;
  }

  _renderList() {
    if (this._definitions.length === 0) {
      return html`<div class="h-72">
        <aiux-empty-state-content
          icon="document-outline"
          heading-text=${i18n.getMessage('No definitions yet')}
          body-text=${i18n.getMessage(
            'A definition says which records to publish, where in Confluence, and what the pages look like.'
          )}
        ></aiux-empty-state-content>
      </div>`;
    }
    const visible = this._visible;
    return html`
      ${this._renderFilters(visible.length)}
      ${visible.length === 0
        ? html`<p class="text-sm">${i18n.getMessage('No definition matches your search.')}</p>`
        : html`<div class="overflow-x-auto">
            <table class="aiux-table aiux-table-sm">
              <caption class="sr-only">
                ${i18n.getMessage('Publishing definitions')}
              </caption>
              <thead>
                <tr>
                  <th scope="col">${i18n.getMessage('Name')}</th>
                  <th scope="col">${i18n.getMessage('Table')}</th>
                  <th scope="col">${i18n.getMessage('Space')}</th>
                  <th scope="col">${i18n.getMessage('Status')}</th>
                  <th scope="col" class="text-end">${i18n.getMessage('Pages')}</th>
                  ${this.isAdmin
                    ? html`<th scope="col">
                        <span class="sr-only">${i18n.getMessage('Actions')}</span>
                      </th>`
                    : nothing}
                </tr>
              </thead>
              <tbody>
                ${repeat(
                  visible,
                  item => item.id,
                  item => this._renderRow(item)
                )}
              </tbody>
            </table>
          </div>`}
    `;
  }

  render() {
    return html`
      <div class="mx-auto max-w-7xl p-4 sm:p-6">
        ${pageHeader({
          title: i18n.getMessage('Definitions'),
          description: i18n.getMessage('What gets published to Confluence, and how.'),
          actions: this.isAdmin
            ? html`<a class="aiux-btn aiux-btn-primary" href=${this.link('/definitions/new')}
                >${i18n.getMessage('New definition')}</a
              >`
            : nothing
        })}
        ${this._error ? errorAlert(this._error, this._load) : nothing}
        ${this._definitions
          ? html`<section class="aiux-card min-w-0 bg-base-100 shadow-sm" aria-label=${i18n.getMessage('Definitions')}>
              <div class="aiux-card-body gap-4 p-4">${this._renderList()}</div>
            </section>`
          : this._error
            ? nothing
            : loadingPanel()}
      </div>
    `;
  }
}
