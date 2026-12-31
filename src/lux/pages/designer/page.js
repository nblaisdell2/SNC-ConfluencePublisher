import {html, css, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {AIUXElement, decorators} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import '@servicenow/aiux/aiux-components-empty-state-content';
import {api} from '../../api.js';
import {setDocumentTitle} from '../../utils/document-title.js';
import {withPublisher} from '../../utils/publisher-element.js';
import {errorAlert, loadingPanel, pageHeader} from '../../utils/templates.js';

const {acl, global} = decorators;

@global(false)
@acl([{roles: ['x_2356682_conflu_0.admin']}])
@customElement('x-2356682-conflu-0-confluence-publisher-designer-page')
export default class DesignerPage extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
      min-height: 100%;
    }
  `;

  @state() _definitions = null;
  @state() _error = '';

  firstUpdated() {
    setDocumentTitle(this, i18n.getMessage('Page Designer - Confluence Publisher'));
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

  _renderList() {
    if (this._definitions.length === 0) {
      return html`<div class="h-72">
        <aiux-empty-state-content
          icon="document-template"
          heading-text=${i18n.getMessage('No pages to design yet')}
          body-text=${i18n.getMessage('Create a definition first. Its pages are designed here.')}
          show-action
        >
          <a slot="action" class="aiux-btn aiux-btn-primary" href=${this.link('/definitions/new')}
            >${i18n.getMessage('New definition')}</a
          >
        </aiux-empty-state-content>
      </div>`;
    }
    return html`<ul class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      ${this._definitions.map(
        item => html`<li class="aiux-card bg-base-100 shadow-sm">
          <div class="aiux-card-body gap-1 p-4">
            <h2 class="text-base font-medium break-words">
              <a class="aiux-link" href=${this.link(`/designer/${item.id}`)}>${item.name}</a>
            </h2>
            <p class="text-sm break-words text-text-secondary">${item.source_table_label}</p>
            <p class="text-sm text-text-secondary">
              ${i18n.getMessage('Blocks: {0}', [this.formatNumber(item.blocks)])}
            </p>
            ${item.template
              ? html`<p class="text-sm text-text-secondary">
                  ${i18n.getMessage('Uses a Confluence template page')}
                </p>`
              : nothing}
          </div>
        </li>`
      )}
    </ul>`;
  }

  render() {
    return html`
      <div class="mx-auto max-w-7xl p-4 sm:p-6">
        ${pageHeader({
          title: i18n.getMessage('Page Designer'),
          description: i18n.getMessage('Choose the definition whose pages you want to design.')
        })}
        ${this._error ? errorAlert(this._error, this._load) : nothing}
        ${this._definitions ? this._renderList() : this._error ? nothing : loadingPanel()}
      </div>
    `;
  }
}
