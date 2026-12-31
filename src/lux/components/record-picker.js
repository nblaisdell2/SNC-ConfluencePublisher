import {html, css} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import '@servicenow/aiux/aiux-components-control';
import {TABLES} from '../constants.js';
import {withPublisher} from '../utils/publisher-element.js';
import {FIELD_LAYOUT} from '../utils/fields.js';

/**
 * Choose a record of any table. Fires publisher:record-picked with {value, displayValue}.
 *
 * The packaged picker looks up its settings through a real reference field, so it is given one of
 * ours and told to search another table.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-record-picker')
export class RecordPicker extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: String}) label = '';
  @property({type: String}) table = '';
  @property({type: String}) query = '';
  @property({type: String}) value = '';
  @property({type: String}) displayValue = '';

  focus() {
    this.renderRoot.querySelector('aiux-control-reference-connected')?.focus();
  }

  _onChange = e => {
    e.stopPropagation();
    this.dispatchEvent(
      new CustomEvent('publisher:record-picked', {
        detail: {value: e.detail.value || '', displayValue: e.detail.displayValue || ''},
        bubbles: true,
        composed: true
      })
    );
  };

  render() {
    return html`
      <aiux-control-reference-connected
        .fieldLayout=${FIELD_LAYOUT}
        name="record"
        label=${this.label}
        .value=${this.value}
        .displayValue=${this.displayValue}
        .recordSysId=${'-1'}
        .tableName=${TABLES.run}
        .fieldName=${'publishing_definition'}
        .referenceTable=${this.table}
        .overrideReferenceTable=${this.table}
        .query=${this.query}
        ?disabled=${!this.table}
        @AIUX_CONTROL_REFERENCE_CONNECTED#VALUE_CHANGED=${this._onChange}
      ></aiux-control-reference-connected>
    `;
  }
}
