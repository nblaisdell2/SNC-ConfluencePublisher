import {html, css, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {repeat} from 'lit/directives/repeat.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {icon} from '@servicenow/aiux/aiux-directive-icon';
import {approximate} from '../designer/approximate.js';
import {canPlace, childrenOf, columnCount} from '../designer/block-tree.js';
import {blockIcon, blockLabel, placeLabel} from '../designer/block-types.js';
import {withPublisher} from '../utils/publisher-element.js';
import './adf-view.js';

const WIDTHS = {
  two_equal: '1fr 1fr',
  wide_left: '2fr 1fr',
  wide_right: '1fr 2fr',
  three_equal: '1fr 1fr 1fr'
};

const ARROWS = {ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right'};

/**
 * The page being designed. It draws the given blocks and reports what the user does:
 * publisher:block-select {id}, publisher:block-action {id, action}, publisher:block-step {id, direction},
 * publisher:block-drag {id}, publisher:block-drop {target}, publisher:drag-end,
 * publisher:place-select {parent, column}.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-design-canvas')
export class DesignCanvas extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
    ul {
      min-height: 2.5rem;
    }
    .block {
      position: relative;
      border: 1px solid transparent;
      border-radius: 0.375rem;
    }
    .block:hover {
      border-color: var(--color-base-300);
    }
    .block.selected {
      border-color: var(--color-primary);
      box-shadow: 0 0 0 1px var(--color-primary);
    }
    .block.moving {
      border-style: dashed;
    }
    .block.dragged {
      opacity: 0.5;
    }
    .problem {
      border-color: var(--color-error);
    }
    .columns {
      display: grid;
      gap: 0.75rem;
      grid-template-columns: minmax(0, 1fr);
    }
    @media (min-width: 768px) {
      .columns {
        grid-template-columns: var(--columns);
      }
    }
    .place {
      border: 1px dashed var(--color-base-300);
      border-radius: 0.375rem;
      padding: 0.5rem;
    }
    .place.chosen {
      border-color: var(--color-primary);
      border-style: solid;
    }
    .line {
      height: 4px;
      border-radius: 2px;
      background-color: var(--color-primary);
    }
    @media (any-pointer: coarse) {
      button {
        min-width: 48px;
        min-height: 48px;
      }
    }
    @media (forced-colors: active) {
      .block.selected,
      .place.chosen {
        outline: 2px solid Highlight;
      }
      .line {
        forced-color-adjust: none;
        background-color: Highlight;
      }
    }
  `;

  @property({type: Array}) blocks = [];
  @property({type: String}) selected = '';
  @property({type: String}) moving = '';
  /** What is being dragged: {id, type}. New blocks have no ID. */
  @property({type: Object}) drag = null;
  @property({type: Object}) problems = {};
  @property({type: Object}) place = null;
  @property({type: Boolean}) usesTemplate = false;
  @state() _over = null;

  willUpdate(changed) {
    if (changed.has('drag') && !this.drag) {
      this._over = null;
    }
  }

  async focusBlock(id, control = 'select') {
    await this.updateComplete;
    this.renderRoot.querySelector(`[data-block="${CSS.escape(id)}"] [data-control="${control}"]`)?.focus();
  }

  _fire(name, detail) {
    this.dispatchEvent(new CustomEvent(name, {detail, bubbles: true, composed: true}));
  }

  // ----- Mouse -----

  _onClick = e => {
    if (e.target.closest('button')) {
      return;
    }
    const id = e.target.closest('[data-block]')?.dataset.block || '';
    this._fire('publisher:block-select', {id});
  };

  _onDragStart = e => {
    const element = e.target.closest('[data-block]');
    if (element) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', element.dataset.block);
      this._fire('publisher:block-drag', {id: element.dataset.block});
    }
  };

  _onDragEnd = () => this._fire('publisher:drag-end');

  /** The innermost list under the pointer that may hold the dragged block. */
  _findTarget(e) {
    let list = e.target.closest('[data-list]');
    if (!list) {
      list = this.renderRoot.querySelector('[data-list]');
    }
    while (list) {
      const {parent, column} = list.dataset;
      if (canPlace(this.blocks, this.drag.id, this.drag.type, parent)) {
        const items = [...list.children].filter(
          item => item.dataset.block && item.dataset.block !== this.drag.id
        );
        const index = items.filter(item => {
          const box = item.getBoundingClientRect();
          return e.clientY > box.top + box.height / 2;
        }).length;
        return {parent, column: Number(column), index};
      }
      list = list.parentElement?.closest('[data-list]');
    }
    return null;
  }

  _onDragOver = e => {
    if (!this.drag) {
      return;
    }
    const target = this._findTarget(e);
    if (target) {
      e.preventDefault();
      e.dataTransfer.dropEffect = this.drag.id ? 'move' : 'copy';
    }
    if (JSON.stringify(target) !== JSON.stringify(this._over)) {
      this._over = target;
    }
  };

  _onDragLeave = e => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      this._over = null;
    }
  };

  _onDrop = e => {
    if (this.drag && this._over) {
      e.preventDefault();
      this._fire('publisher:block-drop', {target: this._over});
    }
  };

  // ----- Buttons and keyboard -----

  _onSelect = e => this._fire('publisher:block-select', {id: e.currentTarget.dataset.id});

  _onAction = e => {
    const {id, control} = e.currentTarget.dataset;
    this._fire('publisher:block-action', {id, action: control});
  };

  _onMoveKey = e => {
    const {id} = e.currentTarget.dataset;
    if (this.moving !== id) {
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this._fire('publisher:block-action', {id, action: 'cancel-move'});
    } else if (e.key === 'Tab') {
      this._fire('publisher:block-action', {id, action: 'move'});
    } else if (ARROWS[e.key]) {
      e.preventDefault();
      let direction = ARROWS[e.key];
      if (getComputedStyle(this).direction === 'rtl') {
        direction = {left: 'right', right: 'left'}[direction] || direction;
      }
      this._fire('publisher:block-step', {id, direction});
    }
  };

  _onPlace = e => {
    const {parent, column} = e.currentTarget.dataset;
    this._fire('publisher:place-select', {parent, column: Number(column)});
  };

  // ----- Drawing -----

  _renderToolbar(block) {
    const moving = this.moving === block.id;
    const action = (control, name, label) => html`<button
      type="button"
      class="aiux-btn aiux-btn-xs aiux-btn-ghost"
      data-control=${control}
      data-id=${block.id}
      aria-label=${label}
      title=${label}
      @click=${this._onAction}
    >
      ${icon({name, size: 'sm'})}
    </button>`;
    return html`
      <div
        role="group"
        class="flex flex-wrap items-center gap-1"
        aria-label=${i18n.getMessage('Actions for {0}', [block.name])}
      >
        <button
          type="button"
          class="aiux-btn aiux-btn-xs ${moving ? 'aiux-btn-primary' : 'aiux-btn-ghost'}"
          data-control="move"
          data-id=${block.id}
          aria-pressed=${moving ? 'true' : 'false'}
          aria-label=${i18n.getMessage('Move {0}', [block.name])}
          aria-describedby="move-help"
          @click=${this._onAction}
          @keydown=${this._onMoveKey}
        >
          ${icon({name: 'drag-dots', size: 'sm'})}
          ${moving ? i18n.getMessage('Moving') : i18n.getMessage('Move')}
        </button>
        ${action('up', 'arrow-up', i18n.getMessage('Move {0} up', [block.name]))}
        ${action('down', 'arrow-down', i18n.getMessage('Move {0} down', [block.name]))}
        ${action('duplicate', 'duplicate', i18n.getMessage('Duplicate {0}', [block.name]))}
        ${action('delete', 'trash', i18n.getMessage('Delete {0}', [block.name]))}
      </div>
    `;
  }

  _renderContent(block) {
    if (block.type === 'layout') {
      const widths = WIDTHS[block.layout_type].replaceAll('1fr', 'minmax(0, 1fr)').replaceAll('2fr', 'minmax(0, 2fr)');
      return html`<div class="columns" style="--columns: ${widths}">
        ${Array.from({length: columnCount(block)}, (_, column) => this._renderPlace(block, column))}
      </div>`;
    }
    if (block.type === 'expand') {
      return html`
        <p class="mb-2 font-medium break-words">
          ${icon({name: 'chevron-down', size: 'sm'})} ${block.static_value}
        </p>
        ${this._renderPlace(block, 0)}
      `;
    }
    const content = approximate(block);
    return content.length > 0
      ? html`<x-2356682-conflu-0-confluence-publisher-adf-view
          inert
          .document=${{type: 'doc', content}}
        ></x-2356682-conflu-0-confluence-publisher-adf-view>`
      : html`<p class="text-sm text-text-secondary">
          ${i18n.getMessage('Empty. Fill it in under Block settings.')}
        </p>`;
  }

  _renderPlace(block, column) {
    const label = placeLabel(this.blocks, block.id, column);
    const chosen = this.place?.parent === block.id && this.place.column === column;
    return html`<div class="place ${chosen ? 'chosen' : ''} min-w-0">
      ${this._renderList(block.id, column, label)}
      <button
        type="button"
        class="aiux-btn aiux-btn-xs aiux-btn-ghost mt-1"
        data-parent=${block.id}
        data-column=${column}
        aria-pressed=${chosen ? 'true' : 'false'}
        aria-label=${i18n.getMessage('Add new blocks to: {0}', [label])}
        @click=${this._onPlace}
      >
        ${icon({name: 'plus', size: 'sm'})}
        ${chosen ? i18n.getMessage('New blocks go here') : i18n.getMessage('Add here')}
      </button>
    </div>`;
  }

  _renderBlock(block) {
    const selected = this.selected === block.id;
    const problem = this.problems[block.id];
    const classes = [
      'block p-2',
      selected ? 'selected' : '',
      this.moving === block.id ? 'moving' : '',
      this.drag?.id === block.id ? 'dragged' : '',
      problem ? 'problem' : ''
    ];
    return html`
      <li class=${classes.join(' ')} data-block=${block.id} draggable="true">
        <div class="mb-1 flex flex-wrap items-center justify-between gap-1">
          <button
            type="button"
            class="aiux-btn aiux-btn-xs aiux-btn-ghost h-auto min-w-0 justify-start text-start font-normal"
            data-control="select"
            data-id=${block.id}
            aria-pressed=${selected ? 'true' : 'false'}
            @click=${this._onSelect}
          >
            ${icon({name: blockIcon(block.type), size: 'sm'})}
            <span class="min-w-0 break-words text-text-secondary"
              >${i18n.getMessage('{0}: {1}', [blockLabel(block.type), block.name])}</span
            >
          </button>
          ${selected ? this._renderToolbar(block) : nothing}
        </div>
        ${this._renderContent(block)}
        ${this.usesTemplate && !block.parent_block
          ? html`<p class="mt-1 text-xs text-text-secondary">
              ${i18n.getMessage('Goes where the template page says')} <code>${`\${${block.name}}`}</code>
            </p>`
          : nothing}
        ${problem ? html`<p class="mt-1 text-sm text-error">${problem}</p>` : nothing}
      </li>
    `;
  }

  _renderList(parent, column, label) {
    const blocks = childrenOf(this.blocks, parent, column);
    const over = this._over?.parent === parent && this._over.column === column ? this._over.index : -1;
    const line = html`<li class="line" role="presentation"></li>`;
    const others = blocks.filter(block => block.id !== this.drag?.id);
    return html`
      <ul class="flex flex-col gap-2" data-list data-parent=${parent} data-column=${column} aria-label=${label}>
        ${repeat(
          blocks,
          block => block.id,
          block => html`
            ${over !== -1 && others.indexOf(block) === over ? line : nothing} ${this._renderBlock(block)}
          `
        )}
        ${over !== -1 && over >= others.length ? line : nothing}
      </ul>
    `;
  }

  render() {
    return html`
      <p id="move-help" class="sr-only">
        ${i18n.getMessage(
          'Press Space to pick up the block, the arrow keys to move it, Space to drop it and Escape to cancel.'
        )}
      </p>
      <div
        role="group"
        aria-label=${i18n.getMessage('Page design')}
        class="min-h-96 rounded border border-base-300 bg-base-100 p-3 sm:p-6"
        @click=${this._onClick}
        @dragstart=${this._onDragStart}
        @dragend=${this._onDragEnd}
        @dragover=${this._onDragOver}
        @dragleave=${this._onDragLeave}
        @drop=${this._onDrop}
      >
        ${this._renderList('', 0, i18n.getMessage('Page'))}
        <slot></slot>
      </div>
    `;
  }
}
