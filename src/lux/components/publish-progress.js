import {html, css, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {api} from '../api.js';
import {POLL_INTERVAL_MS} from '../constants.js';
import {withPublisher} from '../utils/publisher-element.js';

/**
 * Progress of background publishing. Checks every few seconds while runs are waiting and the page
 * is visible. Set `since` to follow a publish that just started. Fires publisher:progress-finished
 * when nothing is waiting any more, and publisher:progress-changed when counts change.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-publish-progress')
export class PublishProgress extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
    }
  `;

  @property({type: String}) definition = '';
  @property({type: String}) since = '';
  @state() _counts = null;
  @state() _error = '';
  _timer = null;
  _request = 0;

  connectedCallback() {
    super.connectedCallback();
    // Server rendering has no page visibility
    globalThis.document?.addEventListener?.('visibilitychange', this._onVisibility);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener('visibilitychange', this._onVisibility);
    clearTimeout(this._timer);
    this._request++;
  }

  updated(changed) {
    if (changed.has('definition') || changed.has('since')) {
      this._counts = null;
      this.check();
    }
  }

  _onVisibility = () => {
    if (!document.hidden && this._isWaiting(this._counts)) {
      this.check();
    }
  };

  _isWaiting(counts) {
    return Boolean(counts && counts.queued + counts.in_progress > 0);
  }

  async check() {
    clearTimeout(this._timer);
    const request = ++this._request;
    const before = this._counts;
    let counts;
    try {
      counts = await api.progress(this.definition, this.since);
      this._error = '';
    } catch (e) {
      if (request === this._request && this._isWaiting(before)) {
        this._error = e.message;
        this._schedule();
      }
      return;
    }
    if (request !== this._request) {
      return;
    }
    this._counts = counts;
    if (before && JSON.stringify(before) !== JSON.stringify(counts)) {
      this._fire('publisher:progress-changed', counts);
    }
    if (this._isWaiting(counts)) {
      this._schedule();
    } else if (this.since || this._isWaiting(before)) {
      this._fire('publisher:progress-finished', counts);
    }
  }

  _schedule() {
    this._timer = setTimeout(() => {
      if (!document.hidden) {
        this.check();
      }
    }, POLL_INTERVAL_MS);
  }

  _fire(name, detail) {
    this.dispatchEvent(new CustomEvent(name, {detail, bubbles: true, composed: true}));
  }

  render() {
    const counts = this._counts;
    const waiting = this._isWaiting(counts);
    if (!counts || (!waiting && !this.since)) {
      return nothing;
    }
    const done = counts.success + counts.error + counts.skipped;
    const total = done + counts.queued + counts.in_progress;
    return html`
      <section
        class="aiux-card aiux-card-border bg-base-100"
        aria-label=${i18n.getMessage('Publishing progress')}
      >
        <div class="aiux-card-body gap-2 p-4">
          <h2 class="text-sm font-semibold text-text-primary">
            ${waiting ? i18n.getMessage('Publishing') : i18n.getMessage('Publishing finished')}
          </h2>
          ${this.since
            ? html`<progress
                class="aiux-progress aiux-progress-primary w-full"
                aria-label=${i18n.getMessage('Records processed')}
                value=${done}
                max=${Math.max(total, 1)}
              ></progress>`
            : nothing}
          <p role="status" class="text-sm text-text-secondary">
            ${this.since
              ? i18n.getMessage(
                  'Waiting: {0}. Published: {1}. Failed: {2}. Skipped: {3}.',
                  [counts.queued + counts.in_progress, counts.success, counts.error, counts.skipped].map(String)
                )
              : i18n.getMessage('Waiting: {0}', [String(counts.queued + counts.in_progress)])}
          </p>
          ${this._error ? html`<p role="alert" class="text-sm text-error">${this._error}</p>` : nothing}
        </div>
      </section>
    `;
  }
}
