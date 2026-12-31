import {html, css} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import '@servicenow/aiux/aiux-components-list';
import {withPublisher} from '../utils/publisher-element.js';

const LIST_OPTIONS = {
  headerSize: 'sm',
  showConditionBuilderButton: false,
  showFilterOverview: false,
  showActivityPanelButton: false,
  showViewSwitcher: false,
  showEditRowAction: false,
  enableColumnFiltering: false
};

/** A live table of the records that a condition matches. */
@customElement('x-2356682-conflu-0-confluence-publisher-matching-records')
export class MatchingRecords extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: String}) table = '';
  @property({type: String}) query = '';

  _open = e => {
    // The list leaves opening records to us
    const {listTable, listSysId, referenceTable, referenceSysId} = e.detail;
    const table = referenceTable || listTable;
    const id = referenceSysId || listSysId;
    if (table && id && id !== '-1') {
      window.open(
        `/${encodeURIComponent(table)}.do?sys_id=${encodeURIComponent(id)}`,
        '_blank',
        'noopener'
      );
    }
  };

  render() {
    if (!this.table || !this.query) {
      return html`<p class="text-sm text-text-secondary">
        ${i18n.getMessage('Choose a table and a condition to see the matching records.')}
      </p>`;
    }
    return html`
      <p class="mb-2 text-sm text-text-secondary">
        ${i18n.getMessage('Only records that you can read are listed.')}
      </p>
      <div class="h-[32rem]">
        <aiux-list-connected
          .table=${this.table}
          .fixedQuery=${this.query}
          .pageSize=${20}
          .listOptions=${{...LIST_OPTIONS, heading: i18n.getMessage('Matching records')}}
          @aiux-list-connected:reference-link-clicked=${this._open}
        ></aiux-list-connected>
      </div>
    `;
  }
}
