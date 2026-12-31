import {html, nothing} from 'lit';
import {i18n} from '@servicenow/aiux/aiux-services';
import {icon} from '@servicenow/aiux/aiux-directive-icon';
import '@servicenow/aiux/aiux-components-alert';
import '@servicenow/aiux/aiux-components-core';
import {statusLabel} from './labels.js';

const STATUS_CLASS = {
  success: 'aiux-badge-success',
  error: 'aiux-badge-error',
  skipped: 'aiux-badge-neutral',
  queued: 'aiux-badge-info',
  in_progress: 'aiux-badge-warning'
};

export function statusBadge(status) {
  return html`<span
    class="aiux-badge aiux-badge-sm aiux-badge-soft whitespace-nowrap ${STATUS_CLASS[status] ||
    'aiux-badge-neutral'}"
    >${statusLabel(status)}</span
  >`;
}

export function pageHeader({title, description, actions = nothing, back = nothing}) {
  return html`
    <header class="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div class="min-w-0">
        ${back}
        <h1 class="text-2xl font-bold break-words text-text-primary">${title}</h1>
        ${description
          ? html`<p class="mt-1 text-sm break-words text-text-secondary">${description}</p>`
          : nothing}
      </div>
      <div class="flex flex-wrap gap-2">${actions}</div>
    </header>
  `;
}

export function backLink(href, label) {
  return html`<a class="aiux-link mb-2 inline-flex items-center gap-1 text-sm" href=${href}>
    ${icon({name: 'arrow-left', size: 'sm'})} ${label}
  </a>`;
}

export function errorAlert(message, retry) {
  return html`
    <aiux-alert-message type="error" message=${message}>
      ${retry
        ? html`<button type="button" class="aiux-btn aiux-btn-sm mt-2" @click=${retry}>
            ${i18n.getMessage('Try again')}
          </button>`
        : nothing}
    </aiux-alert-message>
  `;
}

export function loadingPanel() {
  return html`
    <div role="status" class="flex flex-col gap-4">
      <span class="sr-only">${i18n.getMessage('Loading')}</span>
      <div class="aiux-skeleton h-24 w-full"></div>
      <div class="aiux-skeleton h-64 w-full"></div>
    </div>
  `;
}

export function busyIcon(busy) {
  return busy
    ? html`<span class="aiux-loading aiux-loading-spinner aiux-loading-xs" aria-hidden="true"></span>`
    : nothing;
}

/**
 * Ask before doing something. `onClose` runs for every way of closing it.
 */
export function confirmDialog({title, body, confirmLabel, danger, busy, error, onConfirm, onClose}) {
  return html`
    <aiux-modal
      open
      size="sm"
      no-dividers
      label=${title}
      @aiux-modal:close=${e => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <h2 slot="header" class="text-lg font-semibold">${title}</h2>
      <div class="flex flex-col gap-3 text-sm">
        ${body} ${error ? errorAlert(error) : nothing}
      </div>
      <div slot="footer" class="flex flex-wrap justify-end gap-2">
        <button type="button" class="aiux-btn" @click=${onClose}>${i18n.getMessage('Cancel')}</button>
        <button
          type="button"
          class="aiux-btn ${danger ? 'aiux-btn-error' : 'aiux-btn-primary'}"
          ?disabled=${busy}
          @click=${onConfirm}
        >
          ${busyIcon(busy)} ${confirmLabel}
        </button>
      </div>
    </aiux-modal>
  `;
}
