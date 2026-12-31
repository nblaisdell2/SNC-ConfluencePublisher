import {html, css, nothing} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {icon} from '@servicenow/aiux/aiux-directive-icon';
import {BLOCK_TYPES, blockIcon, blockLabel} from '../designer/block-types.js';
import {withPublisher} from '../utils/publisher-element.js';

/**
 * The blocks that can be added to a page. Click adds one, and dragging puts it somewhere specific.
 * Fires publisher:palette-add, publisher:palette-drag and publisher:drag-end.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-block-palette')
export class BlockPalette extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
    ul {
      display: grid;
      gap: 0.5rem;
      grid-template-columns: repeat(auto-fill, minmax(min(11rem, 100%), 1fr));
    }
    button {
      cursor: grab;
    }
    @media (any-pointer: coarse) {
      button {
        min-height: 48px;
      }
    }
  `;

  @property({type: Boolean}) usesTemplate = false;
  @property({type: String}) place = '';

  _fire(name, detail) {
    this.dispatchEvent(new CustomEvent(name, {detail, bubbles: true, composed: true}));
  }

  _add = e => this._fire('publisher:palette-add', {type: e.currentTarget.dataset.type});

  _onDragStart = e => {
    const {type} = e.currentTarget.dataset;
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/plain', blockLabel(type));
    this._fire('publisher:palette-drag', {type});
  };

  _onDragEnd = () => this._fire('publisher:drag-end');

  render() {
    // A template page decides the order and the columns itself
    const types = BLOCK_TYPES.filter(type => !this.usesTemplate || type !== 'layout');
    return html`
      <h2 class="mb-1 text-sm font-semibold text-text-primary">${i18n.getMessage('Add a block')}</h2>
      <p class="mb-3 text-xs text-text-secondary">
        ${this.place
          ? i18n.getMessage('Click to add to: {0}', [this.place])
          : i18n.getMessage('Click, or drag onto the page')}
      </p>
      <ul>
        ${types.map(
          type => html`<li>
            <button
              type="button"
              class="aiux-btn aiux-btn-sm h-auto w-full justify-start py-2 text-start font-normal"
              draggable="true"
              data-type=${type}
              aria-label=${i18n.getMessage('Add {0}', [blockLabel(type)])}
              @click=${this._add}
              @dragstart=${this._onDragStart}
              @dragend=${this._onDragEnd}
            >
              ${icon({name: blockIcon(type), size: 'sm'})}
              <span class="min-w-0 break-words">${blockLabel(type)}</span>
            </button>
          </li>`
        )}
      </ul>
      ${this.usesTemplate
        ? html`<p class="mt-3 text-xs text-text-secondary">
            ${i18n.getMessage('Columns are not offered, because the template page sets the layout.')}
          </p>`
        : nothing}
    `;
  }
}
