import {html, css, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {icon} from '@servicenow/aiux/aiux-directive-icon';
import '@servicenow/aiux/aiux-components-condition-builder';
import {withPublisher} from '../utils/publisher-element.js';

/**
 * A button that opens the fields of a table. Fires publisher:field-picked with {field}, which may be
 * a related field such as caller_id.name.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-field-inserter')
export class FieldInserter extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: String}) table = '';
  @property({type: String}) label = '';
  @state() _open = false;

  focus() {
    this.renderRoot.querySelector('button')?.focus();
  }

  _toggle = () => {
    this._open = !this._open;
  };

  _onKeydown = e => {
    if (e.key === 'Escape' && this._open) {
      e.stopPropagation();
      e.preventDefault();
      this._close();
    }
  };

  _close() {
    this._open = false;
    this.focus();
  }

  _onPick = e => {
    e.stopPropagation();
    const field = e.detail.combinedPath;
    this._close();
    this._live.announce(i18n.getMessage('Field added: {0}', [field]));
    this.dispatchEvent(
      new CustomEvent('publisher:field-picked', {detail: {field}, bubbles: true, composed: true})
    );
  };

  render() {
    const label = this.label || i18n.getMessage('Insert a field');
    return html`
      <div role="group" aria-label=${label} @keydown=${this._onKeydown}>
        <button
          type="button"
          class="aiux-btn aiux-btn-sm"
          aria-expanded=${this._open ? 'true' : 'false'}
          aria-controls="fields"
          ?disabled=${!this.table}
          @click=${this._toggle}
        >
          ${icon({name: 'plus', size: 'sm'})} ${label}
        </button>
        <div
          id="fields"
          class="mt-2 h-[21.5rem] max-w-md overflow-clip rounded border border-base-300 bg-base-100 px-3"
          ?hidden=${!this._open}
        >
          ${this._open
            ? html`<aiux-dot-walk-connected
                .tableName=${this.table}
                @dot-walk-connected-path-updated=${this._onPick}
              ></aiux-dot-walk-connected>`
            : nothing}
        </div>
      </div>
    `;
  }
}
