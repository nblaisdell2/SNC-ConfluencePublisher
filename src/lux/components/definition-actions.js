import {html, css, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {api} from '../api.js';
import {textField} from '../utils/fields.js';
import {withPublisher} from '../utils/publisher-element.js';
import {confirmDialog} from '../utils/templates.js';

/**
 * Duplicate and Delete buttons of a definition, with their dialogs. Fires
 * publisher:definition-duplicated with the copy, and publisher:definition-deleted.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-definition-actions')
export class DefinitionActions extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: Object}) definition = null;
  @property({type: Boolean}) small = false;
  @state() _dialog = '';
  @state() _name = '';
  @state() _busy = false;
  @state() _error = '';

  _open(dialog) {
    this._error = '';
    this._dialog = dialog;
  }

  _duplicate = () => {
    this._name = i18n.getMessage('Copy of {0}', [this.definition.name]).slice(0, 100);
    this._open('duplicate');
  };

  _delete = () => this._open('delete');

  _close = async () => {
    const dialog = this._dialog;
    this._dialog = '';
    await this.updateComplete;
    this.renderRoot.querySelector(`[data-action="${dialog}"]`)?.focus();
  };

  _onName = (name, value) => {
    this._name = value;
  };

  async _run(action, eventName) {
    this._busy = true;
    this._error = '';
    try {
      const detail = await action();
      this._dialog = '';
      this.dispatchEvent(new CustomEvent(eventName, {detail, bubbles: true, composed: true}));
    } catch (e) {
      this._error = e.message;
    } finally {
      this._busy = false;
    }
  }

  _confirmDuplicate = () =>
    this._run(async () => {
      const copy = await api.duplicateDefinition(this.definition.id, this._name);
      this.notify(i18n.getMessage('Copy created. It is inactive until you turn it on.'));
      return copy;
    }, 'publisher:definition-duplicated');

  _confirmDelete = () =>
    this._run(async () => {
      await api.deleteDefinition(this.definition.id);
      this.notify(i18n.getMessage('Definition deleted'));
      return {id: this.definition.id};
    }, 'publisher:definition-deleted');

  _renderDialog() {
    const {name, blocks, pages} = this.definition;
    if (this._dialog === 'duplicate') {
      return confirmDialog({
        title: i18n.getMessage('Duplicate definition'),
        body: html`
          <p>
            ${i18n.getMessage(
              'Copies the settings and the page design. Pages already in Confluence stay with the original.'
            )}
          </p>
          ${textField({
            name: 'copy_name',
            label: i18n.getMessage('Name of the copy'),
            value: this._name,
            maxlength: 100,
            onChange: this._onName
          })}
        `,
        confirmLabel: i18n.getMessage('Duplicate'),
        busy: this._busy,
        error: this._error,
        onConfirm: this._confirmDuplicate,
        onClose: this._close
      });
    }
    return confirmDialog({
      title: i18n.getMessage('Delete definition'),
      body: html`
        <p>${i18n.getMessage('Delete "{0}"? This cannot be undone.', [name])}</p>
        <ul class="list-disc ps-5">
          <li>${i18n.getMessage('Content blocks that will be deleted: {0}', [this.formatNumber(blocks)])}</li>
          <li>
            ${i18n.getMessage(
              'Confluence pages that stay, but will no longer be updated: {0}',
              [this.formatNumber(pages)]
            )}
          </li>
          <li>${i18n.getMessage('Records waiting to be published will be dropped.')}</li>
          <li>${i18n.getMessage('Finished runs stay in Audit.')}</li>
        </ul>
        <p>${i18n.getMessage('To only stop publishing, make the definition inactive instead.')}</p>
      `,
      confirmLabel: i18n.getMessage('Delete'),
      danger: true,
      busy: this._busy,
      error: this._error,
      onConfirm: this._confirmDelete,
      onClose: this._close
    });
  }

  render() {
    if (!this.definition) {
      return nothing;
    }
    const size = this.small ? 'aiux-btn-sm' : '';
    return html`
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="aiux-btn ${size}"
          data-action="duplicate"
          aria-haspopup="dialog"
          aria-label=${i18n.getMessage('Duplicate {0}', [this.definition.name])}
          @click=${this._duplicate}
        >
          ${i18n.getMessage('Duplicate')}
        </button>
        <button
          type="button"
          class="aiux-btn ${size}"
          data-action="delete"
          aria-haspopup="dialog"
          aria-label=${i18n.getMessage('Delete {0}', [this.definition.name])}
          @click=${this._delete}
        >
          ${i18n.getMessage('Delete')}
        </button>
      </div>
      ${this._dialog ? this._renderDialog() : nothing}
    `;
  }
}
