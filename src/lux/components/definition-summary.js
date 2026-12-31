import {html, css} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import '@servicenow/aiux/aiux-components-condition-builder';
import {matchOptions, modeOptions, optionLabel} from '../utils/definition.js';
import {withPublisher} from '../utils/publisher-element.js';

/** All settings of a definition as text, for people who cannot edit it and for the last wizard step. */
@customElement('x-2356682-conflu-0-confluence-publisher-definition-summary')
export class DefinitionSummary extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: Object}) values = {};

  render() {
    const values = this.values;
    const yesNo = value => (value ? i18n.getMessage('Yes') : i18n.getMessage('No'));
    const rows = [
      [i18n.getMessage('Name'), values.name],
      [i18n.getMessage('Table'), values.source_table_label || values.source_table],
      [
        i18n.getMessage('Which records'),
        html`<cb-store-provider table-name=${values.source_table} .encodedQuery=${values.condition}>
          <cb-filter-overview
            .tableName=${values.source_table}
            .encodedQuery=${values.condition}
            .readOnly=${true}
          ></cb-filter-overview>
        </cb-store-provider>`
      ],
      [i18n.getMessage('Confluence site'), values.connection_name],
      [i18n.getMessage('Space'), values.target_space_key],
      [i18n.getMessage('Parent page'), values.parent_page_id || i18n.getMessage('Top of the space')],
      [i18n.getMessage('Page title'), values.title_template],
      [
        i18n.getMessage('Page content'),
        values.template_page_id
          ? i18n.getMessage('Confluence template page {0}', [values.template_page_id])
          : i18n.getMessage('Designed in ServiceNow')
      ],
      [i18n.getMessage('What publishing does'), optionLabel(modeOptions(), values.mode)],
      [i18n.getMessage('How to find the page to update'), optionLabel(matchOptions(), values.match_strategy)],
      [i18n.getMessage('Replace pages made by others'), yesNo(values.take_over_pages)],
      [i18n.getMessage('Most records at once'), this.formatNumber(Number(values.max_records) || 0)],
      [i18n.getMessage('Version comment'), values.version_message_template || i18n.getMessage('Standard text')],
      [i18n.getMessage('Active'), yesNo(values.active)]
    ];
    return html`
      <dl class="grid grid-cols-1 gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
        ${rows.map(
          ([label, value]) => html`<div class="min-w-0">
            <dt class="text-xs text-text-secondary">${label}</dt>
            <dd class="break-words text-text-primary">${value}</dd>
          </div>`
        )}
      </dl>
    `;
  }
}
