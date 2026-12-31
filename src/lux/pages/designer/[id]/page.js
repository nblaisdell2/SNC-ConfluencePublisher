import {html, css, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {AIUXElement, decorators} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {clearDirty, registerDirty} from '@servicenow/aiux/aiux-client';
import {api} from '../../../api.js';
import {
  History,
  MAX_BLOCKS,
  addTarget,
  childrenOf,
  createBlock,
  duplicateBlock,
  findBlock,
  insertBlock,
  moveBlock,
  normalize,
  positionOf,
  removeBlock,
  stepTarget,
  subtree,
  updateBlock
} from '../../../designer/block-tree.js';
import {blockLabel, blockProblem, initialValues, placeLabel} from '../../../designer/block-types.js';
import {buildStarter, getStarters} from '../../../designer/starters.js';
import {setDocumentTitle} from '../../../utils/document-title.js';
import {withPublisher} from '../../../utils/publisher-element.js';
import {backLink, busyIcon, confirmDialog, errorAlert, loadingPanel, pageHeader} from '../../../utils/templates.js';
import '../../../components/block-palette.js';
import '../../../components/block-settings.js';
import '../../../components/design-canvas.js';
import '../../../components/page-preview.js';

const {acl, global} = decorators;

const DIRTY_KEY = 'confluence-publisher-design';

let lastId = 0;
const makeId = () => `new-${++lastId}`;

@global(false)
@acl([{roles: ['x_2356682_conflu_0.admin']}])
@customElement('x-2356682-conflu-0-confluence-publisher-design-page')
export default class DesignPage extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
      min-height: 100%;
    }
    .panes {
      display: grid;
      gap: 1rem;
      grid-template-columns: minmax(0, 1fr);
      align-items: start;
    }
    @media (min-width: 1024px) {
      .panes {
        grid-template-columns: 15rem minmax(0, 1fr) 20rem;
      }
      .side {
        position: sticky;
        top: 1rem;
        max-height: calc(100dvh - 8rem);
        overflow-y: auto;
      }
    }
  `;

  static async loader(ctx) {
    return {id: ctx.params.id};
  }

  @state() _definition = null;
  @state() _blocks = [];
  @state() _saved = [];
  @state() _selected = '';
  @state() _place = null;
  @state() _drag = null;
  @state() _moving = '';
  @state() _problems = {};
  @state() _mode = 'design';
  @state() _record = {value: '', displayValue: ''};
  @state() _error = '';
  @state() _saveError = '';
  @state() _conflict = false;
  @state() _asking = false;
  @state() _busy = false;
  _history = new History([]);
  _beforeMove = null;
  _version = '';
  _loadedId = '';

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('keydown', this._onKeydown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('keydown', this._onKeydown);
    clearDirty(DIRTY_KEY);
  }

  updated() {
    // Also runs when a link opens another design while this page is open
    const id = this.loaderData?.id;
    if (id && id !== this._loadedId) {
      this._loadedId = id;
      this._definition = null;
      this._record = {value: '', displayValue: ''};
      this._load();
    }
  }

  _load = async () => {
    const id = this._loadedId;
    this._error = '';
    this._asking = false;
    try {
      const [definition, design] = await Promise.all([api.definition(id), api.blocks(id)]);
      if (id !== this._loadedId) {
        return;
      }
      this._definition = definition;
      this._selected = '';
      this._place = null;
      this._start(design);
      setDocumentTitle(this, i18n.getMessage('Design of {0} - Confluence Publisher', [definition.name]));
    } catch (e) {
      if (id === this._loadedId) {
        this._error = e.message;
      }
    }
  };

  /** Begin with a design as it is saved. */
  _start({blocks, version}) {
    this._version = version;
    this._blocks = normalize(blocks);
    this._saved = this._blocks;
    this._history = new History(this._blocks);
    this._moving = '';
    this._problems = {};
    this._saveError = '';
    this._conflict = false;
    clearDirty(DIRTY_KEY);
  }

  get _canvas() {
    return this.renderRoot.querySelector('x-2356682-conflu-0-confluence-publisher-design-canvas');
  }

  get _usesTemplate() {
    return Boolean(this._definition.template_page_id);
  }

  get _isChanged() {
    return this._blocks !== this._saved;
  }

  // ----- Changes -----

  _apply(blocks, group = null) {
    this._history.push(blocks, group);
    this._show(this._history.value);
  }

  _show(blocks) {
    this._blocks = blocks;
    if (!findBlock(blocks, this._selected)) {
      this._selected = '';
    }
    if (this._place && !findBlock(blocks, this._place.parent)) {
      this._place = null;
    }
    // Problems are shown after trying to save. Then they disappear as they are solved.
    if (Object.keys(this._problems).length > 0) {
      this._problems = this._findProblems();
    }
    if (this._isChanged) {
      registerDirty(DIRTY_KEY, {message: i18n.getMessage('The page design has changes that are not saved.')});
    } else {
      clearDirty(DIRTY_KEY);
    }
  }

  _undo = () => {
    this._endMove();
    this._show(this._history.undo());
    this._live.announce(i18n.getMessage('Undone'));
  };

  _redo = () => {
    this._endMove();
    this._show(this._history.redo());
    this._live.announce(i18n.getMessage('Redone'));
  };

  _onKeydown = e => {
    const isTyping = e
      .composedPath()
      .some(element => element.matches?.('input, textarea, select, [contenteditable]'));
    if (isTyping || this._mode !== 'design' || this._asking || !(e.ctrlKey || e.metaKey)) {
      return;
    }
    const key = e.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) {
        this._redo();
      } else {
        this._undo();
      }
    }
  };

  _describePosition(id) {
    const {parent, column, index, count} = positionOf(this._blocks, id);
    return i18n.getMessage('{0}, position {1} of {2}', [
      placeLabel(this._blocks, parent, column),
      this.formatNumber(index + 1),
      this.formatNumber(count)
    ]);
  }

  _insert(type, target) {
    if (this._blocks.length >= MAX_BLOCKS) {
      this.notify(
        i18n.getMessage('A page can have at most {0} blocks.', [this.formatNumber(MAX_BLOCKS)]),
        'warning'
      );
      return;
    }
    const block = createBlock(this._blocks, makeId(), type, blockLabel(type), initialValues(type));
    this._endMove();
    this._apply(insertBlock(this._blocks, block, target));
    this._selected = block.id;
    this._live.announce(
      i18n.getMessage('{0} added. {1}', [block.name, this._describePosition(block.id)])
    );
  }

  _onAdd = e => {
    const {type} = e.detail;
    const place = this._place;
    const parent = place && findBlock(this._blocks, place.parent);
    const allowed = parent && (parent.type === 'layout' ? type !== 'layout' : !['layout', 'expand'].includes(type));
    this._insert(type, allowed ? {...place} : addTarget(this._blocks, this._selected, type));
  };

  _onSelect = e => {
    if (e.detail.id !== this._selected) {
      this._endMove();
    }
    this._selected = e.detail.id;
    this._place = null;
  };

  _onPlaceSelect = e => {
    const {parent, column} = e.detail;
    const isChosen = this._place?.parent === parent && this._place.column === column;
    this._place = isChosen ? null : {parent, column};
  };

  _onChanged = e => {
    this._apply(updateBlock(this._blocks, this._selected, e.detail.changes), e.detail.group);
  };

  _onBlockPlace = e => {
    const {parent, column} = e.detail;
    this._apply(moveBlock(this._blocks, this._selected, {parent, column}));
    this._live.announce(this._describePosition(this._selected));
  };

  _onAction = e => {
    const {id, action} = e.detail;
    switch (action) {
      case 'move':
        this._toggleMove(id);
        break;
      case 'cancel-move':
        this._cancelMove(id);
        break;
      case 'up':
      case 'down':
        this._endMove();
        this._step(id, action, null);
        this._canvas.focusBlock(id, action);
        break;
      case 'duplicate':
        this._duplicate(id);
        break;
      case 'delete':
        this._delete(id);
        break;
    }
  };

  _duplicate(id) {
    if (this._blocks.length + subtree(this._blocks, id).length > MAX_BLOCKS) {
      this.notify(
        i18n.getMessage('A page can have at most {0} blocks.', [this.formatNumber(MAX_BLOCKS)]),
        'warning'
      );
      return;
    }
    const copy = duplicateBlock(this._blocks, id, makeId);
    this._endMove();
    this._apply(copy.blocks);
    this._selected = copy.id;
    this._live.announce(i18n.getMessage('Copy added. {0}', [this._describePosition(copy.id)]));
    this._canvas.focusBlock(copy.id);
  }

  _delete(id) {
    const {parent, column, index} = positionOf(this._blocks, id);
    const {name} = findBlock(this._blocks, id);
    this._endMove();
    this._apply(removeBlock(this._blocks, id));
    this._live.announce(i18n.getMessage('{0} deleted. Use Undo to bring it back.', [name]));
    // Continue at the next block, the previous one, or the one around it
    const siblings = childrenOf(this._blocks, parent, column);
    const next = siblings[index]?.id || siblings[index - 1]?.id || parent;
    if (next) {
      this._selected = next;
      this._canvas.focusBlock(next);
    } else {
      this.renderRoot.querySelector('#canvas-title')?.focus();
    }
  }

  // ----- Moving with the keyboard -----

  _toggleMove(id) {
    if (this._moving === id) {
      this._endMove();
      this._live.announce(i18n.getMessage('Dropped. {0}', [this._describePosition(id)]));
      return;
    }
    this._moving = id;
    this._beforeMove = this._blocks;
    this._live.announce(
      i18n.getMessage(
        '{0} picked up. {1}. Use the arrow keys to move, Space to drop, Escape to cancel.',
        [findBlock(this._blocks, id).name, this._describePosition(id)]
      )
    );
  }

  _endMove() {
    this._moving = '';
    this._beforeMove = null;
    // The next move is undone on its own
    this._history.group = null;
  }

  _cancelMove(id) {
    const before = this._beforeMove;
    this._endMove();
    this._show(this._history.cancelGroup(before));
    this._live.announce(i18n.getMessage('Move cancelled. {0}', [this._describePosition(id)]));
    this._canvas.focusBlock(id, 'move');
  }

  _step(id, direction, group) {
    const target = stepTarget(this._blocks, id, direction);
    if (!target) {
      this._live.announce(
        i18n.getMessage('Cannot move further. {0}', [this._describePosition(id)])
      );
      return;
    }
    this._apply(moveBlock(this._blocks, id, target), group);
    this._live.announce(this._describePosition(id));
  }

  _onStep = e => {
    const {id, direction} = e.detail;
    this._step(id, direction, 'move');
    this._canvas.focusBlock(id, 'move');
  };

  // ----- Dragging -----

  _onPaletteDrag = e => {
    this._drag = {id: '', type: e.detail.type};
  };

  _onBlockDrag = e => {
    this._endMove();
    this._drag = {id: e.detail.id, type: findBlock(this._blocks, e.detail.id).type};
  };

  _onDragEnd = () => {
    this._drag = null;
  };

  _onDrop = e => {
    const {id, type} = this._drag;
    this._drag = null;
    if (id) {
      this._apply(moveBlock(this._blocks, id, e.detail.target));
      this._selected = id;
      this._live.announce(i18n.getMessage('Dropped. {0}', [this._describePosition(id)]));
    } else {
      this._insert(type, e.detail.target);
    }
  };

  // ----- Saving -----

  _findProblems() {
    const problems = {};
    for (const block of this._blocks) {
      const problem = blockProblem(block, this._blocks, this._usesTemplate);
      if (problem) {
        problems[block.id] = problem;
      }
    }
    return problems;
  }

  _save = async () => {
    this._endMove();
    this._saveError = '';
    this._conflict = false;
    this._problems = this._findProblems();
    const [first] = Object.keys(this._problems);
    if (first) {
      this._mode = 'design';
      this._selected = first;
      this._saveError = i18n.getMessage('Not saved. {0}: {1}', [
        findBlock(this._blocks, first).name || blockLabel(findBlock(this._blocks, first).type),
        this._problems[first]
      ]);
      await this.updateComplete;
      this._canvas.focusBlock(first);
      return;
    }
    const sent = this._blocks;
    this._busy = true;
    try {
      const saved = await api.saveBlocks(this._loadedId, sent, this._version);
      const selected = sent.findIndex(block => block.id === this._selected);
      // New blocks have their real IDs now, so earlier versions cannot be restored
      this._start(saved);
      this._selected = this._blocks[selected]?.id || '';
      this._place = null;
      this.notify(i18n.getMessage('Page design saved'));
    } catch (e) {
      this._saveError = e.message;
      this._conflict = e.status === 409;
    } finally {
      this._busy = false;
    }
  };

  _askReload = () => {
    this._asking = true;
  };

  _closeDialog = async () => {
    this._asking = false;
    await this.updateComplete;
    this.renderRoot.querySelector('[data-save]')?.focus();
  };

  // ----- Page -----

  _onMode = e => {
    this._endMove();
    this._mode = e.currentTarget.dataset.mode;
  };

  _onRecord = e => {
    this._record = {value: e.detail.value, displayValue: String(e.detail.displayValue)};
  };

  _useStarter = e => {
    const starter = getStarters(this._definition.source_table).find(
      item => item.id === e.currentTarget.dataset.id
    );
    this._apply(buildStarter(starter, makeId));
    this._selected = this._blocks[0].id;
    this._canvas.focusBlock(this._selected);
  };

  _renderActions() {
    const mode = (value, label) => html`<button
      type="button"
      class="aiux-btn aiux-join-item ${this._mode === value ? 'aiux-btn-active' : ''}"
      data-mode=${value}
      aria-pressed=${this._mode === value ? 'true' : 'false'}
      @click=${this._onMode}
    >
      ${label}
    </button>`;
    return html`
      <div class="aiux-join" role="group" aria-label=${i18n.getMessage('View')}>
        ${mode('design', i18n.getMessage('Design'))} ${mode('preview', i18n.getMessage('Preview'))}
      </div>
      <button
        type="button"
        class="aiux-btn"
        ?disabled=${this._history.past.length === 0 || this._busy}
        @click=${this._undo}
      >
        ${i18n.getMessage('Undo')}
      </button>
      <button
        type="button"
        class="aiux-btn"
        ?disabled=${this._history.future.length === 0 || this._busy}
        @click=${this._redo}
      >
        ${i18n.getMessage('Redo')}
      </button>
      <button
        type="button"
        class="aiux-btn aiux-btn-primary"
        data-save
        ?disabled=${!this._isChanged || this._busy}
        @click=${this._save}
      >
        ${busyIcon(this._busy)} ${i18n.getMessage('Save')}
      </button>
    `;
  }

  _renderEmpty() {
    const starters = this._usesTemplate ? [] : getStarters(this._definition.source_table);
    return html`<div class="flex flex-col items-center gap-3 p-6 text-center">
      <p class="text-sm text-text-secondary">
        ${i18n.getMessage('This page is empty. Drag a block here, or click one to add it.')}
      </p>
      ${starters.map(
        starter => html`<button type="button" class="aiux-btn aiux-btn-sm" data-id=${starter.id} @click=${this._useStarter}>
          ${i18n.getMessage('Start with: {0}', [starter.label])}
        </button>`
      )}
    </div>`;
  }

  _renderDesign() {
    const selected = findBlock(this._blocks, this._selected) || null;
    const place = this._place ? placeLabel(this._blocks, this._place.parent, this._place.column) : '';
    return html`
      <div
        class="panes"
        ?inert=${this._busy}
      >
        <section class="side aiux-card bg-base-100 p-4 shadow-sm" aria-label=${i18n.getMessage('Blocks')}>
          <x-2356682-conflu-0-confluence-publisher-block-palette
            .usesTemplate=${this._usesTemplate}
            .place=${place}
            @publisher:palette-add=${this._onAdd}
            @publisher:palette-drag=${this._onPaletteDrag}
            @publisher:drag-end=${this._onDragEnd}
          ></x-2356682-conflu-0-confluence-publisher-block-palette>
        </section>
        <section class="min-w-0" aria-labelledby="canvas-title">
          <h2 id="canvas-title" tabindex="-1" class="mb-2 text-lg font-semibold break-words text-text-primary">
            ${this._definition.title_template}
          </h2>
          <x-2356682-conflu-0-confluence-publisher-design-canvas
            .blocks=${this._blocks}
            .selected=${this._selected}
            .moving=${this._moving}
            .drag=${this._drag}
            .problems=${this._problems}
            .place=${this._place}
            .usesTemplate=${this._usesTemplate}
            @publisher:block-select=${this._onSelect}
            @publisher:block-action=${this._onAction}
            @publisher:block-step=${this._onStep}
            @publisher:block-drag=${this._onBlockDrag}
            @publisher:block-drop=${this._onDrop}
            @publisher:drag-end=${this._onDragEnd}
            @publisher:place-select=${this._onPlaceSelect}
          >
            ${this._blocks.length === 0 ? this._renderEmpty() : nothing}
          </x-2356682-conflu-0-confluence-publisher-design-canvas>
        </section>
        <section class="side aiux-card bg-base-100 p-4 shadow-sm" aria-label=${i18n.getMessage('Block settings')}>
          <x-2356682-conflu-0-confluence-publisher-block-settings
            .block=${selected}
            .blocks=${this._blocks}
            .table=${this._definition.source_table}
            .problem=${this._problems[this._selected] || ''}
            @publisher:block-changed=${this._onChanged}
            @publisher:block-place=${this._onBlockPlace}
          ></x-2356682-conflu-0-confluence-publisher-block-settings>
        </section>
      </div>
    `;
  }

  _renderPreview() {
    return html`<div class="aiux-card bg-base-100 p-4 shadow-sm">
      <x-2356682-conflu-0-confluence-publisher-page-preview
        .definition=${this._loadedId}
        .table=${this._definition.source_table}
        .query=${this._definition.condition}
        .draft=${{blocks: this._blocks}}
        .record=${this._record.value}
        .recordLabel=${this._record.displayValue}
        @publisher:record-picked=${this._onRecord}
      ></x-2356682-conflu-0-confluence-publisher-page-preview>
    </div>`;
  }

  _renderDesigner() {
    return html`
      ${pageHeader({
        title: this._definition.name,
        description: this._isChanged ? i18n.getMessage('Changes are not saved yet') : i18n.getMessage('Page design'),
        back: backLink(this.link(`/definitions/${this._loadedId}`), i18n.getMessage('Definition')),
        actions: this._renderActions()
      })}
      <div class="mb-4 flex flex-col gap-3">
        ${this._saveError ? errorAlert(this._saveError, this._conflict ? this._askReload : null) : nothing}
        ${this._usesTemplate
          ? html`<aiux-alert-message
              type="info"
              message=${i18n.getMessage(
                'This definition uses a Confluence template page. Each block replaces its name on that page, so the order here does not matter.'
              )}
            ></aiux-alert-message>`
          : nothing}
      </div>
      ${this._mode === 'design' ? this._renderDesign() : this._renderPreview()}
      ${this._asking
        ? confirmDialog({
            title: i18n.getMessage('Load the latest version'),
            body: html`<p>
              ${i18n.getMessage('Your own changes that are not saved will be lost.')}
            </p>`,
            confirmLabel: i18n.getMessage('Load the latest version'),
            danger: true,
            onConfirm: this._load,
            onClose: this._closeDialog
          })
        : nothing}
    `;
  }

  render() {
    return html`
      <div class="mx-auto p-4 sm:p-6">
        ${this._error
          ? html`${backLink(this.link('/designer'), i18n.getMessage('Page Designer'))}
            ${errorAlert(this._error, this._load)}`
          : nothing}
        ${this._definition ? this._renderDesigner() : this._error ? nothing : loadingPanel()}
      </div>
    `;
  }
}
