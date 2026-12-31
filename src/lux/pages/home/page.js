import {html, css} from 'lit';
import {customElement} from 'lit/decorators.js';
import {AIUXElement, decorators} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';

const {acl, global} = decorators;

// Placeholder. The real interface is planned for a later phase; until then the
// app is used through its classic forms and lists. Kept private to this
// experience so it can't become /home for other AIUX apps.
@global(false)
@acl([{roles: ['admin']}])
@customElement('x-2356682-conflu-0-confluence-publisher-home-page')
export default class HomePage extends AIUXElement {
  static styles = css`
    :host {
      display: block;
    }
  `;

  render() {
    return html`
      <section class="aiux-card bg-surface-primary mx-auto max-w-3xl">
        <div class="aiux-card-body">
          <h1 class="text-2xl font-bold text-text-primary">
            ${i18n.getMessage('Confluence Publisher')}
          </h1>
          <p class="text-sm leading-relaxed text-text-secondary">
            ${i18n.getMessage(
              'This interface is not built yet. Use the Confluence Publisher menu in the classic navigator.'
            )}
          </p>
        </div>
      </section>
    `;
  }
}
