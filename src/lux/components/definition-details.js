import {html, css, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {clearDirty, registerDirty} from '@servicenow/aiux/aiux-client';
import {api} from '../api.js';
import {checkDefinition} from '../utils/definition.js';
import {withPublisher} from '../utils/publisher-element.js';
import {busyIcon, errorAlert} from '../utils/templates.js';
import './definition-fields.js';
import './definition-summary.js';

const DIRTY_KEY = 'confluence-publisher-definition';

/**
 * Settings of a saved definition: a form for app admins, text for everyone else. Fires
 * publisher:definition-saved with the saved definition, and publisher:definition-reload.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-definition-details')
export class DefinitionDetails extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: Object}) definition = null;
  @state() _values = null;
  @state() _errors = {};
  @state() _error = '';
  @state() _conflict = false;
  @state() _busy = false;

  willUpdate(changed) {
    if (changed.has('definition')) {
      this._reset();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearDirty(DIRTY_KEY);
  }

  _reset = () => {
    this._values = this.definition;
    this._errors = {};
    this._error = '';
    this._conflict = false;
    clearDirty(DIRTY_KEY);
  };

  _onChanged = e => {
    this._values = {...this._values, ...e.detail};
    const errors = {...this._errors};
    for (const field of Object.keys(e.detail)) {
      delete errors[field];
    }
    this._errors = errors;
    registerDirty(DIRTY_KEY, {message: i18n.getMessage('This definition has changes that are not saved.')});
  };

  _save = async () => {
    this._errors = checkDefinition(this._values);
    if (Object.keys(this._errors).length > 0) {
      await this.updateComplete;
      for (const group of this.renderRoot.querySelectorAll('[data-section]')) {
        await group.updateComplete;
      }
      const invalid = [...this.renderRoot.querySelectorAll('[data-section]')].find(
        group => Object.keys(checkDefinition(this._values, group.fieldNames)).length > 0
      );
      invalid?.focusError();
      return;
    }
    this._busy = true;
    this._error = '';
    try {
      const saved = await api.saveDefinition(this._values);
      clearDirty(DIRTY_KEY);
      this.notify(i18n.getMessage('Definition saved'));
      this._fire('publisher:definition-saved', saved);
    } catch (e) {
      this._error = e.message;
      this._conflict = e.status === 409;
    } finally {
      this._busy = false;
    }
  };

  _reload = () => {
    clearDirty(DIRTY_KEY);
    this._fire('publisher:definition-reload');
  };

  _fire(name, detail) {
    this.dispatchEvent(new CustomEvent(name, {detail, bubbles: true, composed: true}));
  }

  _renderSection(section, title) {
    return html`
      <section class="min-w-0" aria-label=${title}>
        <h2 class="mb-4 text-base font-semibold text-text-primary">${title}</h2>
        <x-2356682-conflu-0-confluence-publisher-definition-fields
          data-section=${section}
          .section=${section}
          .values=${this._values}
          .errors=${this._errors}
          @publisher:definition-changed=${this._onChanged}
        ></x-2356682-conflu-0-confluence-publisher-definition-fields>
      </section>
    `;
  }

  render() {
    if (!this._values) {
      return nothing;
    }
    if (!this.definition.can_edit) {
      return html`<x-2356682-conflu-0-confluence-publisher-definition-summary
        .values=${this.definition}
      ></x-2356682-conflu-0-confluence-publisher-definition-summary>`;
    }
    const changed = this._values !== this.definition;
    return html`
      <div class="grid grid-cols-1 gap-8 lg:grid-cols-2">
        ${this._renderSection('records', i18n.getMessage('Records'))}
        ${this._renderSection('destination', i18n.getMessage('Destination'))}
        ${this._renderSection('page', i18n.getMessage('Page'))}
        ${this._renderSection('behavior', i18n.getMessage('Behavior'))}
      </div>
      <div class="mt-6 flex flex-col gap-3 border-t border-base-300 pt-4">
        ${this._error ? errorAlert(this._error, this._conflict ? this._reload : null) : nothing}
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="aiux-btn aiux-btn-primary"
            ?disabled=${this._busy}
            @click=${this._save}
          >
            ${busyIcon(this._busy)} ${i18n.getMessage('Save')}
          </button>
          <button type="button" class="aiux-btn" ?disabled=${!changed || this._busy} @click=${this._reset}>
            ${i18n.getMessage('Undo changes')}
          </button>
          <span role="status" class="text-sm text-text-secondary">
            ${changed ? i18n.getMessage('Changes are not saved yet') : nothing}
          </span>
        </div>
      </div>
    `;
  }
}
