import {html, css, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {AIUXElement, decorators} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {clearDirty, navigate, registerDirty} from '@servicenow/aiux/aiux-client';
import {api} from '../../../api.js';
import {copyBlocks, normalize} from '../../../designer/block-tree.js';
import {buildStarter, getStarters} from '../../../designer/starters.js';
import {NEW_DEFINITION, SECTIONS, checkDefinition} from '../../../utils/definition.js';
import {setDocumentTitle} from '../../../utils/document-title.js';
import {radioField, selectField} from '../../../utils/fields.js';
import {withPublisher} from '../../../utils/publisher-element.js';
import {backLink, busyIcon, errorAlert, pageHeader} from '../../../utils/templates.js';
import '../../../components/definition-fields.js';
import '../../../components/definition-summary.js';
import '../../../components/matching-records.js';
import '../../../components/page-preview.js';

const {acl, global} = decorators;

const DIRTY_KEY = 'confluence-publisher-new-definition';
const STEPS = ['records', 'destination', 'page', 'behavior', 'review'];

let lastId = 0;
const makeId = () => `new-${++lastId}`;

@global(false)
@acl([{roles: ['x_2356682_conflu_0.admin']}])
@customElement('x-2356682-conflu-0-confluence-publisher-new-definition-page')
export default class NewDefinitionPage extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
      min-height: 100%;
    }
    @media (forced-colors: active) {
      [aria-current='step'] {
        outline: 2px solid Highlight;
      }
    }
  `;

  @state() _step = 0;
  @state() _values = {...NEW_DEFINITION};
  @state() _errors = {};
  @state() _error = '';
  @state() _busy = '';
  @state() _start = 'blank';
  @state() _source = '';
  @state() _blocks = [];
  @state() _definitions = [];
  @state() _record = {value: '', displayValue: ''};

  firstUpdated() {
    setDocumentTitle(this, i18n.getMessage('New definition - Confluence Publisher'));
    api.definitions().then(
      result => {
        this._definitions = result.definitions.filter(item => item.blocks > 0);
      },
      () => {
        // Only needed for copying another design
        this._definitions = [];
      }
    );
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearDirty(DIRTY_KEY);
  }

  get _draft() {
    const {source_table, title_template, template_page_id, connection_config} = this._values;
    return {source_table, title_template, template_page_id, connection_config, blocks: this._blocks};
  }

  _onChanged = e => {
    const tableChanged = 'source_table' in e.detail;
    this._values = {...this._values, ...e.detail};
    if (tableChanged) {
      // Starter layouts belong to a table
      this._record = {value: '', displayValue: ''};
      this._setStart('blank');
    }
    const errors = {...this._errors};
    for (const field of Object.keys(e.detail)) {
      delete errors[field];
    }
    this._errors = errors;
    registerDirty(DIRTY_KEY, {message: i18n.getMessage('The new definition is not saved yet.')});
  };

  _onRecord = e => {
    this._record = {value: e.detail.value, displayValue: String(e.detail.displayValue)};
  };

  // ----- Page content -----

  _setStart(start) {
    this._start = start;
    this._source = '';
    this._blocks = [];
  }

  _onStart = (name, value) => {
    this._setStart(value);
    const starter = getStarters(this._values.source_table).find(item => item.id === value);
    if (starter) {
      this._blocks = buildStarter(starter, makeId);
      if (!this._values.title_template) {
        this._values = {...this._values, title_template: starter.title};
      }
    }
  };

  _onSource = async (name, value) => {
    this._source = value;
    this._blocks = [];
    this._error = '';
    if (!value) {
      return;
    }
    try {
      const {blocks} = await api.blocks(value);
      if (this._source === value) {
        this._blocks = normalize(copyBlocks(blocks, makeId));
      }
    } catch (e) {
      this._error = e.message;
    }
  };

  // ----- Steps -----

  async _go(step) {
    this._step = step;
    this._error = '';
    await this.updateComplete;
    this.renderRoot.querySelector('#step-title')?.focus();
  }

  _previous = () => this._go(this._step - 1);

  _next = async () => {
    this._errors = checkDefinition(this._values, SECTIONS[STEPS[this._step]]);
    if (Object.keys(this._errors).length > 0) {
      await this.updateComplete;
      this.renderRoot.querySelector('[data-section]')?.focusError();
      return;
    }
    this._go(this._step + 1);
  };

  _onStep = e => this._go(Number(e.currentTarget.dataset.step));

  _save = async e => {
    const design = e.currentTarget.dataset.then === 'design';
    this._busy = e.currentTarget.dataset.then;
    this._error = '';
    try {
      const saved = await api.saveDefinition(this._values);
      // If saving the content fails, trying again must not create a second definition
      this._values = {...this._values, id: saved.id, version: saved.version};
      if (this._blocks.length > 0 && !this._values.template_page_id) {
        const {version} = await api.blocks(saved.id);
        await api.saveBlocks(saved.id, this._blocks, version);
      }
      clearDirty(DIRTY_KEY);
      this.notify(i18n.getMessage('Definition created'));
      navigate(design ? `/designer/${saved.id}` : `/definitions/${saved.id}`);
    } catch (error) {
      this._error = this._values.id
        ? i18n.getMessage('The definition was created, but its page content was not saved. Try again. {0}', [
            error.message
          ])
        : error.message;
    } finally {
      this._busy = '';
    }
  };

  _stepTitle(step) {
    switch (step) {
      case 'records':
        return i18n.getMessage('Records');
      case 'destination':
        return i18n.getMessage('Destination');
      case 'page':
        return i18n.getMessage('Page');
      case 'behavior':
        return i18n.getMessage('Behavior');
      default:
        return i18n.getMessage('Review');
    }
  }

  _stepHelp(step) {
    switch (step) {
      case 'records':
        return i18n.getMessage('Choose which records become Confluence pages. Each record gets its own page.');
      case 'destination':
        return i18n.getMessage('Choose where in Confluence the pages go.');
      case 'page':
        return i18n.getMessage('Choose the title and what to start the page with. You can change all of it later.');
      case 'behavior':
        return i18n.getMessage('The usual choices are already filled in.');
      default:
        return i18n.getMessage('Check the settings, then create the definition.');
    }
  }

  _renderSteps() {
    return html`
      <nav aria-label=${i18n.getMessage('Steps')} class="mb-6">
        <ol class="flex flex-wrap gap-2">
          ${STEPS.map((step, index) => {
            const text = i18n.getMessage('{0}. {1}', [this.formatNumber(index + 1), this._stepTitle(step)]);
            const current = index === this._step;
            return html`<li>
              <button
                type="button"
                class="aiux-btn aiux-btn-sm ${current ? 'aiux-btn-primary' : ''}"
                aria-current=${current ? 'step' : 'false'}
                data-step=${index}
                ?disabled=${index > this._step}
                @click=${this._onStep}
              >
                ${text}
              </button>
            </li>`;
          })}
        </ol>
      </nav>
    `;
  }

  _renderFields(section) {
    return html`<x-2356682-conflu-0-confluence-publisher-definition-fields
      data-section=${section}
      .section=${section}
      .values=${this._values}
      .errors=${this._errors}
      @publisher:definition-changed=${this._onChanged}
    ></x-2356682-conflu-0-confluence-publisher-definition-fields>`;
  }

  _renderPreview() {
    return html`<x-2356682-conflu-0-confluence-publisher-page-preview
      .table=${this._values.source_table}
      .query=${this._values.condition}
      .draft=${this._draft}
      .record=${this._record.value}
      .recordLabel=${this._record.displayValue}
      @publisher:record-picked=${this._onRecord}
    ></x-2356682-conflu-0-confluence-publisher-page-preview>`;
  }

  _renderStart() {
    if (this._values.template_page_id) {
      return html`<p class="text-sm text-text-secondary">
        ${i18n.getMessage('The layout comes from the Confluence template page.')}
      </p>`;
    }
    const options = [
      {value: 'blank', displayValue: i18n.getMessage('An empty page')},
      ...getStarters(this._values.source_table).map(starter => ({
        value: starter.id,
        displayValue: i18n.getMessage('Ready-made layout: {0}', [starter.label])
      })),
      ...(this._definitions.length > 0
        ? [{value: 'copy', displayValue: i18n.getMessage('The design of another definition')}]
        : [])
    ];
    return html`
      ${radioField({
        name: 'start',
        label: i18n.getMessage('Start with'),
        value: this._start,
        options,
        onChange: this._onStart
      })}
      ${this._start === 'copy'
        ? selectField({
            name: 'source',
            label: i18n.getMessage('Copy the design of'),
            value: this._source,
            placeholder: i18n.getMessage('Choose a definition'),
            options: this._definitions.map(item => ({value: item.id, label: item.name})),
            onChange: this._onSource
          })
        : nothing}
    `;
  }

  _renderStep(step) {
    const sides = (left, right) => html`
      <div class="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div class="flex min-w-0 flex-col gap-5">${left}</div>
        <div class="min-w-0">${right}</div>
      </div>
    `;
    switch (step) {
      case 'records':
        return sides(
          this._renderFields('records'),
          html`<x-2356682-conflu-0-confluence-publisher-matching-records
            .table=${this._values.source_table}
            .query=${this._values.condition}
          ></x-2356682-conflu-0-confluence-publisher-matching-records>`
        );
      case 'page':
        return sides(html`${this._renderFields('page')} ${this._renderStart()}`, this._renderPreview());
      case 'review':
        return sides(
          html`<x-2356682-conflu-0-confluence-publisher-definition-summary
            .values=${this._values}
          ></x-2356682-conflu-0-confluence-publisher-definition-summary>`,
          this._renderPreview()
        );
      default:
        return html`<div class="max-w-2xl">${this._renderFields(step)}</div>`;
    }
  }

  _renderButtons(step) {
    return html`
      <div class="flex flex-wrap justify-between gap-2 border-t border-base-300 pt-4">
        <button
          type="button"
          class="aiux-btn"
          ?disabled=${this._step === 0 || Boolean(this._busy)}
          @click=${this._previous}
        >
          ${i18n.getMessage('Back')}
        </button>
        ${step === 'review'
          ? html`<div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="aiux-btn"
                data-then="open"
                ?disabled=${Boolean(this._busy)}
                @click=${this._save}
              >
                ${busyIcon(this._busy === 'open')} ${i18n.getMessage('Create')}
              </button>
              <button
                type="button"
                class="aiux-btn aiux-btn-primary"
                data-then="design"
                ?disabled=${Boolean(this._busy)}
                @click=${this._save}
              >
                ${busyIcon(this._busy === 'design')} ${i18n.getMessage('Create and design the page')}
              </button>
            </div>`
          : html`<button type="button" class="aiux-btn aiux-btn-primary" @click=${this._next}>
              ${i18n.getMessage('Next')}
            </button>`}
      </div>
    `;
  }

  render() {
    const step = STEPS[this._step];
    return html`
      <div class="mx-auto max-w-7xl p-4 sm:p-6">
        ${pageHeader({
          title: i18n.getMessage('New definition'),
          back: backLink(this.link('/definitions'), i18n.getMessage('Definitions'))
        })}
        ${this._renderSteps()}
        <section class="aiux-card min-w-0 bg-base-100 shadow-sm" aria-labelledby="step-title">
          <div class="aiux-card-body gap-5 p-4 sm:p-6">
            <div>
              <h2 id="step-title" tabindex="-1" class="text-lg font-semibold text-text-primary">
                ${this._stepTitle(step)}
              </h2>
              <p class="text-sm text-text-secondary">${this._stepHelp(step)}</p>
            </div>
            ${this._renderStep(step)} ${this._error ? errorAlert(this._error) : nothing}
            ${this._renderButtons(step)}
          </div>
        </section>
      </div>
    `;
  }
}
