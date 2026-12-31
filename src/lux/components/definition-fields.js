import {html, css, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import '@servicenow/aiux/aiux-components-control';
import {api} from '../api.js';
import {SECTIONS, matchOptions, modeOptions} from '../utils/definition.js';
import {
  FIELD_LAYOUT,
  checkboxField,
  focusFirstError,
  numberField,
  radioField,
  selectField,
  textField} from '../utils/fields.js';
import {parsePageId} from '../utils/page-id.js';
import {withPublisher} from '../utils/publisher-element.js';
import {errorAlert} from '../utils/templates.js';
import './field-inserter.js';

const messages = error => (error ? [{status: 'error', message: error}] : []);

/**
 * One group of a definition's fields: records, destination, page or behavior.
 * Fires publisher:definition-changed with the changed values.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-definition-fields')
export class DefinitionFields extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: String}) section = 'records';
  @property({type: Object}) values = {};
  @property({type: Object}) errors = {};
  @state() _connections = null;
  @state() _spaces = [];
  @state() _spacesProblem = '';
  @state() _typeSpace = false;
  @state() _error = '';
  _spacesFor = null;

  updated(changed) {
    if (this.section !== 'destination') {
      return;
    }
    if (changed.has('section') && !this._connections) {
      this._loadConnections();
    }
    if (this._spacesFor !== this.values.connection_config) {
      this._spacesFor = this.values.connection_config;
      this._loadSpaces(this._spacesFor);
    }
  }

  get fieldNames() {
    return SECTIONS[this.section];
  }

  focusError() {
    return focusFirstError(this, this.errors);
  }

  _loadConnections = async () => {
    this._error = '';
    try {
      this._connections = (await api.connections()).connections;
      if (!this.values.connection_config && this._connections.length === 1) {
        this._onConnection('connection_config', this._connections[0].id);
      }
    } catch (e) {
      this._error = e.message;
    }
  };

  async _loadSpaces(connection) {
    this._spaces = [];
    this._spacesProblem = '';
    if (!connection) {
      return;
    }
    try {
      const {spaces} = await api.spaces(connection);
      if (connection === this._spacesFor) {
        this._spaces = spaces;
      }
    } catch (e) {
      if (connection === this._spacesFor) {
        this._spacesProblem = e.message;
      }
    }
  }

  _change(changes) {
    this.dispatchEvent(
      new CustomEvent('publisher:definition-changed', {
        detail: changes,
        bubbles: true,
        composed: true
      })
    );
  }

  _onField = (name, value) => this._change({[name]: value});
  _onPageId = (name, value) => this._change({[name]: parsePageId(value)});
  _onCondition = e => this._change({condition: e.detail.value || ''});

  _onTable = e => {
    const table = e.detail.value || '';
    if (table !== this.values.source_table) {
      // A condition and a title only make sense for the table they were made for
      this._change({
        source_table: table,
        source_table_label: String(e.detail.displayValue || ''),
        condition: ''
      });
    }
  };

  _onConnection = (name, value) => {
    const connection = this._connections.find(item => item.id === value);
    this._change({
      connection_config: value,
      connection_name: connection?.name || '',
      target_space_key: connection?.default_space_key || ''
    });
  };

  _onTitleField = e => {
    const title = this.values.title_template;
    this._change({title_template: `${title}${title && !/\s$/.test(title) ? ' ' : ''}\${${e.detail.field}}`});
  };

  _toggleSpace = async () => {
    this._typeSpace = !this._typeSpace;
    await this.updateComplete;
    this.renderRoot.querySelector('[data-field="target_space_key"]')?.focus();
  };

  _field(render, name, label, options = {}) {
    return render({
      name,
      label,
      value: this.values[name],
      error: this.errors[name],
      onChange: this._onField,
      ...options
    });
  }

  _renderRecords() {
    const {source_table: table, condition} = this.values;
    return html`
      ${this._field(textField, 'name', i18n.getMessage('Name'), {
        required: true,
        maxlength: 100,
        help: i18n.getMessage('Only used in ServiceNow, to recognize this definition')
      })}
      <aiux-control-tablename-connected
        .fieldLayout=${FIELD_LAYOUT}
        data-field="source_table"
        name="source_table"
        label=${i18n.getMessage('Table')}
        required
        .value=${table}
        .displayValue=${this.values.source_table_label || ''}
        .dictionaryAttributes=${{canRead: true}}
        ?invalid=${Boolean(this.errors.source_table)}
        .messages=${messages(this.errors.source_table)}
        @AIUX_CONTROL_TABLENAME_CONNECTED#VALUE_CHANGED=${this._onTable}
      ></aiux-control-tablename-connected>
      ${table
        ? html`<aiux-control-conditions-connected
            .fieldLayout=${FIELD_LAYOUT}
            data-field="condition"
            name="condition"
            label=${i18n.getMessage('Which records')}
            required
            helper-content=${i18n.getMessage('Publishing sends every record that matches')}
            .dependentValue=${table}
            .dictionaryAttributes=${{showConditionCount: true}}
            .liveUpdate=${false}
            .value=${condition}
            .messages=${messages(this.errors.condition)}
            @AIUX_CONTROL_CONDITIONS_CONNECTED#VALUE_CHANGED=${this._onCondition}
          ></aiux-control-conditions-connected>`
        : nothing}
    `;
  }

  _renderSpace() {
    const key = this.values.target_space_key;
    const label = i18n.getMessage('Space');
    if (this._typeSpace || this._spaces.length === 0) {
      return html`
        ${this._field(textField, 'target_space_key', i18n.getMessage('Space key'), {
          required: true,
          maxlength: 40,
          help: i18n.getMessage('The short code in the address of the space, such as ENG')
        })}
        ${this._spacesProblem
          ? html`<p class="text-sm text-text-secondary">
              ${i18n.getMessage('The spaces could not be loaded, so type the key. {0}', [this._spacesProblem])}
            </p>`
          : nothing}
        ${this._spaces.length > 0
          ? html`<button type="button" class="aiux-btn aiux-btn-sm self-start" @click=${this._toggleSpace}>
              ${i18n.getMessage('Choose from a list')}
            </button>`
          : nothing}
      `;
    }
    const options = this._spaces.map(space => ({
      value: space.key,
      label: i18n.getMessage('{0} ({1})', [space.name, space.key])
    }));
    if (key && !options.some(option => option.value === key)) {
      options.unshift({value: key, label: key});
    }
    return html`
      ${this._field(selectField, 'target_space_key', label, {
        required: true,
        placeholder: i18n.getMessage('Choose a space'),
        options
      })}
      <button type="button" class="aiux-btn aiux-btn-sm self-start" @click=${this._toggleSpace}>
        ${i18n.getMessage('Type a space key instead')}
      </button>
    `;
  }

  _renderDestination() {
    if (this._error) {
      return errorAlert(this._error, this._loadConnections);
    }
    const connections = this._connections || [];
    return html`
      ${this._field(selectField, 'connection_config', i18n.getMessage('Confluence site'), {
        required: true,
        placeholder: i18n.getMessage('Choose a connection'),
        options: connections.map(item => ({value: item.id, label: item.name})),
        onChange: this._onConnection
      })}
      ${this._connections && connections.length === 0
        ? html`<p class="text-sm">
            <a class="aiux-link" href=${this.link('/connections')}
              >${i18n.getMessage('Add a connection first')}</a
            >
          </p>`
        : nothing}
      ${this.values.connection_config ? this._renderSpace() : nothing}
      ${this._field(textField, 'parent_page_id', i18n.getMessage('Parent page'), {
        help: i18n.getMessage(
          'Optional. Paste a link to the page that new pages go under. Leave empty for the top of the space.'
        ),
        onChange: this._onPageId
      })}
    `;
  }

  _renderPage() {
    return html`
      ${this._field(textField, 'title_template', i18n.getMessage('Page title'), {
        required: true,
        maxlength: 200,
        help: i18n.getMessage('Names in ${ } are replaced with values from each record')
      })}
      <x-2356682-conflu-0-confluence-publisher-field-inserter
        .table=${this.values.source_table}
        label=${i18n.getMessage('Add a field to the title')}
        @publisher:field-picked=${this._onTitleField}
      ></x-2356682-conflu-0-confluence-publisher-field-inserter>
      ${this._field(textField, 'template_page_id', i18n.getMessage('Confluence template page'), {
        help: i18n.getMessage(
          'Optional. Paste a link to a Confluence page to copy its layout. Leave empty to design the page here.'
        ),
        onChange: this._onPageId
      })}
    `;
  }

  _renderBehavior() {
    return html`
      ${this._field(radioField, 'mode', i18n.getMessage('What publishing does'), {
        options: modeOptions()
      })}
      ${this._field(radioField, 'match_strategy', i18n.getMessage('How to find the page to update'), {
        options: matchOptions()
      })}
      ${this.values.match_strategy === 'by_title_in_space'
        ? this._field(checkboxField, 'take_over_pages', i18n.getMessage('Replace pages made by others'), {
            description: i18n.getMessage(
              'Allows replacing the content of a page with the same title that this app did not publish'
            )
          })
        : nothing}
      ${this._field(numberField, 'max_records', i18n.getMessage('Most records at once'), {
        required: true,
        locale: this.locale,
        help: i18n.getMessage('If more records match, nothing is published')
      })}
      ${this._field(textField, 'version_message_template', i18n.getMessage('Version comment'), {
        maxlength: 200,
        help: i18n.getMessage(
          'Optional. Shown in the page history in Confluence. Names in ${ } are replaced with values from the record.'
        )
      })}
      ${this._field(checkboxField, 'active', i18n.getMessage('Active'), {
        description: i18n.getMessage('Only active definitions can publish')
      })}
    `;
  }

  render() {
    const sections = {
      records: () => this._renderRecords(),
      destination: () => this._renderDestination(),
      page: () => this._renderPage(),
      behavior: () => this._renderBehavior()
    };
    return html`<div class="flex flex-col gap-5">${sections[this.section]()}</div>`;
  }
}
