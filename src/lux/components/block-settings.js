import {html, css, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import '@servicenow/aiux/aiux-components-control';
import {placesFor} from '../designer/block-tree.js';
import {blockLabel, placeLabel} from '../designer/block-types.js';
import {CODE_LANGUAGES} from '../designer/choices.js';
import {hasPlaceholder, joinCondition, splitCondition} from '../designer/condition.js';
import {isPlainList} from '../designer/list-source.js';
import {FIELD_LAYOUT, checkboxField, numberField, radioField, selectField, textField} from '../utils/fields.js';
import {panelLabel} from '../utils/labels.js';
import {withPublisher} from '../utils/publisher-element.js';
import './field-inserter.js';

const FORMATTED = ['label', 'heading', 'panel', 'bullet_list', 'numbered_list'];

/**
 * Settings of one block. Fires publisher:block-changed with {changes, group}, where changes with the
 * same group belong together for undo, and publisher:block-place with {parent, column}.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-block-settings')
export class BlockSettings extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: Object}) block = null;
  @property({type: Array}) blocks = [];
  /** Table of the records that get a page. */
  @property({type: String}) table = '';
  @property({type: String}) problem = '';
  @state() _fromRecords = false;
  @state() _asText = false;

  willUpdate(changed) {
    if (changed.has('block') && changed.get('block')?.id !== this.block?.id) {
      this._fromRecords = Boolean(this.block && !isPlainList(this.block) && this.block.source_table);
      this._asText = false;
    }
  }

  _fire(name, detail) {
    this.dispatchEvent(new CustomEvent(name, {detail, bubbles: true, composed: true}));
  }

  _change(changes, group = null) {
    this._fire('publisher:block-changed', {changes, group});
  }

  _onField = (name, value) => this._change({[name]: value});

  // ----- Text -----

  _onText = e =>
    this._change({static_value: e.target.value}, `${this.block.id}-static_value`);

  /** Put a field where the cursor is. */
  _onInsert = async e => {
    const area = this.renderRoot.querySelector('#static_value');
    const {selectionStart, selectionEnd, value} = area;
    const added = `\${${e.detail.field}}`;
    this._change({static_value: value.slice(0, selectionStart) + added + value.slice(selectionEnd)});
    await this.updateComplete;
    area.focus();
    area.setSelectionRange(selectionStart + added.length, selectionStart + added.length);
  };

  _renderText(label, {rows = 4, help} = {}) {
    const hints = [
      help,
      FORMATTED.includes(this.block.type) && this.block.use_formatting
        ? i18n.getMessage('**bold**, *italic*, [link text](https://address)')
        : ''
    ].filter(Boolean);
    return html`
      <div class="flex flex-col gap-1">
        <label class="text-sm text-text-primary" for="static_value">${label}</label>
        <textarea
          id="static_value"
          class="aiux-textarea w-full"
          rows=${rows}
          maxlength="4000"
          aria-describedby="static_value-help"
          .value=${this.block.static_value}
          @input=${this._onText}
        ></textarea>
        <p id="static_value-help" class="text-xs text-text-secondary">
          ${hints.map(hint => html`<span class="block">${hint}</span>`)}
        </p>
        <x-2356682-conflu-0-confluence-publisher-field-inserter
          .table=${this.table}
          @publisher:field-picked=${this._onInsert}
        ></x-2356682-conflu-0-confluence-publisher-field-inserter>
      </div>
      ${FORMATTED.includes(this.block.type)
        ? checkboxField({
            name: 'use_formatting',
            label: i18n.getMessage('Bold, italic and links'),
            value: this.block.use_formatting,
            onChange: this._onField
          })
        : nothing}
    `;
  }

  // ----- Records -----

  _onTable = e => {
    const table = e.detail.value || '';
    if (table !== this.block.source_table) {
      this._change({source_table: table, condition: '', columns: '', column_labels: ''});
    }
  };

  _onColumns = e => {
    const {value, items = []} = e.detail;
    if (value !== this.block.columns) {
      // Labels are stored with commas between them
      const labels = items.map(item => String(item.label).split(/[.>]/).at(-1).replaceAll(',', ' ').trim());
      this._change({columns: value || '', column_labels: labels.join(',').slice(0, 500)});
    }
  };

  _onColumn = e => this._change({columns: e.detail.value || ''});

  _onLink = e => {
    const {rest} = splitCondition(this.block.condition);
    this._change({condition: joinCondition(e.detail.value || '', rest)});
  };

  _onRest = e => {
    const {link} = splitCondition(this.block.condition);
    this._change({condition: joinCondition(link, e.detail.value || '')});
  };

  _toggleText = () => {
    this._asText = !this._asText;
  };

  _renderCondition(table) {
    const {link, rest} = splitCondition(this.block.condition);
    // The condition builder cannot show ${field}
    const mustBeText = hasPlaceholder(rest);
    if (this._asText || mustBeText) {
      return html`
        ${textField({
          name: 'condition',
          label: i18n.getMessage('Condition as text'),
          value: this.block.condition,
          maxlength: 4000,
          help: i18n.getMessage(
            'An encoded query. Names in ${ } are replaced with stored values from the record of the page.'
          ),
          onChange: this._onField
        })}
        ${mustBeText
          ? nothing
          : html`<button type="button" class="aiux-btn aiux-btn-sm self-start" @click=${this._toggleText}>
              ${i18n.getMessage('Use the condition builder')}
            </button>`}
      `;
    }
    return html`
      <aiux-control-fieldname-connected
        .fieldLayout=${FIELD_LAYOUT}
        name="link"
        label=${i18n.getMessage('Field that links to this page')}
        helper-content=${i18n.getMessage('Shows only records where this field is the record of the page')}
        .value=${link}
        .displayValue=${link}
        .dependentValue=${table}
        .types=${['reference']}
        @AIUX_CONTROL_FIELDNAME_CONNECTED#VALUE_CHANGED=${this._onLink}
      ></aiux-control-fieldname-connected>
      <aiux-control-conditions-connected
        .fieldLayout=${FIELD_LAYOUT}
        name="rest"
        label=${i18n.getMessage('Which records')}
        .dependentValue=${table}
        .dictionaryAttributes=${{allowSort: true}}
        .liveUpdate=${false}
        .value=${rest}
        @AIUX_CONTROL_CONDITIONS_CONNECTED#VALUE_CHANGED=${this._onRest}
      ></aiux-control-conditions-connected>
      <button type="button" class="aiux-btn aiux-btn-sm self-start" @click=${this._toggleText}>
        ${i18n.getMessage('Edit the condition as text')}
      </button>
    `;
  }

  _renderRecords(columnsField) {
    const {block} = this;
    // An empty table means the table of the page's record, for tables only
    const table = block.source_table || (block.type === 'table' ? this.table : '');
    return html`
      <aiux-control-tablename-connected
        .fieldLayout=${FIELD_LAYOUT}
        name="source_table"
        label=${i18n.getMessage('Records from table')}
        helper-content=${block.type === 'table'
          ? i18n.getMessage('Leave empty for the same table as the page')
          : ''}
        .value=${block.source_table}
        .dictionaryAttributes=${{canRead: true}}
        @AIUX_CONTROL_TABLENAME_CONNECTED#VALUE_CHANGED=${this._onTable}
      ></aiux-control-tablename-connected>
      ${table
        ? html`
            ${columnsField(table)} ${this._renderCondition(table)}
            ${numberField({
              name: 'max_rows',
              label: i18n.getMessage('Most records to show'),
              value: block.max_rows,
              locale: this.locale,
              onChange: (name, value) =>
                this._change({max_rows: String(Math.max(parseInt(value, 10) || 50, 1))})
            })}
          `
        : nothing}
    `;
  }

  _renderTable() {
    return this._renderRecords(
      table => html`
        <aiux-control-field-list-connected
          .fieldLayout=${FIELD_LAYOUT}
          name="columns"
          label=${i18n.getMessage('Columns')}
          required
          .dependentValue=${table}
          .value=${this.block.columns}
          @AIUX_CONTROL_FIELD_LIST_CONNECTED#VALUE_CHANGED=${this._onColumns}
        ></aiux-control-field-list-connected>
        ${this.block.columns
          ? textField({
              name: 'column_labels',
              label: i18n.getMessage('Column headings'),
              value: this.block.column_labels,
              maxlength: 500,
              help: i18n.getMessage('In the order of the columns, with commas between them'),
              onChange: this._onField
            })
          : nothing}
      `
    );
  }

  _onListSource = (name, value) => {
    this._fromRecords = value === 'records';
    // Typed items win over records, so only one of them may be filled in
    this._change(
      this._fromRecords
        ? {static_value: ''}
        : {static_value: i18n.getMessage('First item'), source_table: '', condition: '', columns: ''}
    );
  };

  _renderListSettings() {
    return html`
      ${radioField({
        name: 'list_source',
        label: i18n.getMessage('Items'),
        value: this._fromRecords ? 'records' : 'typed',
        options: [
          {value: 'typed', displayValue: i18n.getMessage('Typed here')},
          {value: 'records', displayValue: i18n.getMessage('One for each record of a table')}
        ],
        onChange: this._onListSource
      })}
      ${this._fromRecords
        ? this._renderRecords(
            table => html`<aiux-control-fieldname-connected
              .fieldLayout=${FIELD_LAYOUT}
              name="columns"
              label=${i18n.getMessage('Field to show')}
              required
              .dependentValue=${table}
              .value=${this.block.columns}
              .displayValue=${this.block.columns}
              @AIUX_CONTROL_FIELDNAME_CONNECTED#VALUE_CHANGED=${this._onColumn}
            ></aiux-control-fieldname-connected>`
          )
        : this._renderText(i18n.getMessage('List items'), {rows: 6, help: i18n.getMessage('One item on each line')})}
    `;
  }

  // ----- Other types -----

  _onLinkPart = (name, value) => {
    const [text = '', address = ''] = this._linkParts();
    // The parts are stored with a | between them
    const parts = {text, address, [name]: value.replaceAll('|', '')};
    this._change({
      static_value: parts.address ? `${parts.text}|${parts.address}` : parts.text
    });
  };

  _linkParts() {
    const [text = '', address] = this.block.static_value.split('|');
    return address === undefined && /^https?:/i.test(text.trim()) ? ['', text] : [text, address];
  }

  _renderLink() {
    const [text, address] = this._linkParts();
    const field = (name, label, value, help) =>
      textField({name, label, value, help, maxlength: 1900, onChange: this._onLinkPart});
    return html`
      ${field('text', i18n.getMessage('Text'), text, i18n.getMessage('Leave empty to show the address'))}
      ${field(
        'address',
        i18n.getMessage('Address'),
        address,
        i18n.getMessage('Such as https://example.com/${number}')
      )}
    `;
  }

  _onCodeField = e => this._change({code_source_field: e.detail.field, static_value: ''});
  _clearCodeField = () => this._change({code_source_field: ''});

  _renderCode() {
    const {code_source_field: field, code_language: language} = this.block;
    const options = [...CODE_LANGUAGES];
    if (language && !options.some(option => option.value === language)) {
      options.push({value: language, label: language});
    }
    return html`
      ${selectField({
        name: 'code_language',
        label: i18n.getMessage('Language'),
        value: language,
        placeholder: i18n.getMessage('Plain text'),
        options,
        onChange: this._onField
      })}
      ${field
        ? html`<p class="text-sm">
              ${i18n.getMessage('Shows the field')} <code class="break-words">${field}</code>
            </p>
            <button type="button" class="aiux-btn aiux-btn-sm self-start" @click=${this._clearCodeField}>
              ${i18n.getMessage('Type the code instead')}
            </button>`
        : html`<div class="flex flex-col gap-1">
              <label class="text-sm text-text-primary" for="static_value"
                >${i18n.getMessage('Code')}</label
              >
              <textarea
                id="static_value"
                class="aiux-textarea w-full font-mono"
                rows="8"
                maxlength="4000"
                spellcheck="false"
                aria-describedby="static_value-help"
                .value=${this.block.static_value}
                @input=${this._onText}
              ></textarea>
              <p id="static_value-help" class="text-xs text-text-secondary">
                ${i18n.getMessage('Inserted fields show the value of the record. Any other text stays as typed.')}
              </p>
            </div>
            <x-2356682-conflu-0-confluence-publisher-field-inserter
              .table=${this.table}
              @publisher:field-picked=${this._onInsert}
            ></x-2356682-conflu-0-confluence-publisher-field-inserter>
            <x-2356682-conflu-0-confluence-publisher-field-inserter
              .table=${this.table}
              label=${i18n.getMessage('Take all the code from a field')}
              @publisher:field-picked=${this._onCodeField}
            ></x-2356682-conflu-0-confluence-publisher-field-inserter>`}
    `;
  }

  _choice(name, label, options) {
    return selectField({name, label, value: this.block[name], options, onChange: this._onField});
  }

  _renderType() {
    switch (this.block.type) {
      case 'heading':
        return html`${this._renderText(i18n.getMessage('Text'), {rows: 2})}
        ${this._choice(
          'heading_level',
          i18n.getMessage('Size'),
          ['1', '2', '3', '4', '5', '6'].map(level => ({
            value: level,
            label: i18n.getMessage('Heading {0}', [level])
          }))
        )}`;
      case 'label':
        return this._renderText(i18n.getMessage('Text'), {rows: 6});
      case 'panel':
        return html`${this._renderText(i18n.getMessage('Text'))}
        ${this._choice(
          'panel_type',
          i18n.getMessage('Kind'),
          ['info', 'note', 'success', 'warning', 'error'].map(value => ({value, label: panelLabel(value)}))
        )}`;
      case 'status':
        return html`${this._renderText(i18n.getMessage('Text'), {rows: 1})}
        ${this._choice('status_color', i18n.getMessage('Color'), [
          {value: 'neutral', label: i18n.getMessage('Gray')},
          {value: 'blue', label: i18n.getMessage('Blue')},
          {value: 'green', label: i18n.getMessage('Green')},
          {value: 'yellow', label: i18n.getMessage('Yellow')},
          {value: 'red', label: i18n.getMessage('Red')},
          {value: 'purple', label: i18n.getMessage('Purple')}
        ])}`;
      case 'expand':
        return this._renderText(i18n.getMessage('Title'), {rows: 1});
      case 'layout':
        return this._choice('layout_type', i18n.getMessage('Columns'), [
          {value: 'two_equal', label: i18n.getMessage('Two equal columns')},
          {value: 'wide_left', label: i18n.getMessage('Wide left, narrow right')},
          {value: 'wide_right', label: i18n.getMessage('Narrow left, wide right')},
          {value: 'three_equal', label: i18n.getMessage('Three equal columns')}
        ]);
      case 'link':
        return this._renderLink();
      case 'code':
        return this._renderCode();
      case 'table':
        return this._renderTable();
      case 'bullet_list':
      case 'numbered_list':
        return this._renderListSettings();
      default:
        return nothing;
    }
  }

  _onPlace = (name, value) => {
    const [parent, column] = JSON.parse(value);
    this._fire('publisher:block-place', {parent, column});
  };

  _renderPlace() {
    const places = placesFor(this.blocks, this.block.id);
    if (places.length === 1) {
      return nothing;
    }
    const key = (parent, column) => JSON.stringify([parent, Number(column)]);
    return selectField({
      name: 'place',
      label: i18n.getMessage('Place'),
      value: key(this.block.parent_block, this.block.column_index),
      options: places.map(({parent, column}) => ({
        value: key(parent, column),
        label: placeLabel(this.blocks, parent, column)
      })),
      onChange: this._onPlace
    });
  }

  render() {
    if (!this.block) {
      return html`
        <h2 class="mb-1 text-sm font-semibold text-text-primary">${i18n.getMessage('Block settings')}</h2>
        <p class="text-sm text-text-secondary">${i18n.getMessage('Select a block on the page to change it.')}</p>
      `;
    }
    return html`
      <h2 class="mb-3 text-sm font-semibold text-text-primary">
        ${i18n.getMessage('Settings: {0}', [blockLabel(this.block.type)])}
      </h2>
      <div class="flex flex-col gap-4">
        ${this.problem ? html`<p class="text-sm text-error">${this.problem}</p>` : nothing}
        ${this._renderType()}
        ${textField({
          name: 'name',
          label: i18n.getMessage('Block name'),
          value: this.block.name,
          required: true,
          maxlength: 100,
          help: i18n.getMessage('Only shown here, unless a template page uses it'),
          onChange: this._onField
        })}
        ${this._renderPlace()}
      </div>
    `;
  }
}
