import {html, css, nothing} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {icon} from '@servicenow/aiux/aiux-directive-icon';
import {panelLabel} from '../utils/labels.js';
import {withPublisher} from '../utils/publisher-element.js';

const PANEL_ICONS = {
  info: 'circle-info',
  note: 'circle-info',
  success: 'circle-info',
  warning: 'triangle-exclamation',
  error: 'triangle-exclamation'
};

const STATUS_CLASS = {
  neutral: 'aiux-badge-neutral',
  blue: 'aiux-badge-info',
  green: 'aiux-badge-success',
  yellow: 'aiux-badge-warning',
  red: 'aiux-badge-error',
  purple: 'aiux-badge-secondary'
};

/**
 * Draws a Confluence document (ADF) about the way Confluence does. Content is always inserted as
 * text, and only web and mail links become links.
 */
@customElement('x-2356682-conflu-0-confluence-publisher-adf-view')
export class AdfView extends withPublisher(AIUXElement) {
  static styles = css`
    :host {
      display: block;
      overflow-wrap: anywhere;
      line-height: 1.6;
      color: var(--color-text-primary);
    }
    .content > * + * {
      margin-block-start: 0.75rem;
    }
    ul {
      list-style: disc;
      padding-inline-start: 1.5rem;
    }
    ol {
      list-style: decimal;
      padding-inline-start: 1.5rem;
    }
    p {
      min-height: 1.6em;
    }
    blockquote {
      border-inline-start: 2px solid var(--color-base-300);
      padding-inline-start: 1rem;
    }
    .panel {
      border: 1px solid var(--color-base-300);
      border-inline-start-width: 4px;
    }
    .panel-info {
      border-inline-start-color: var(--color-info);
    }
    .panel-note {
      border-inline-start-color: var(--color-secondary);
    }
    .panel-success {
      border-inline-start-color: var(--color-success);
    }
    .panel-warning {
      border-inline-start-color: var(--color-warning);
    }
    .panel-error {
      border-inline-start-color: var(--color-error);
    }
    .columns {
      display: grid;
      gap: 1.5rem;
      grid-template-columns: minmax(0, 1fr);
    }
    @media (min-width: 768px) {
      .columns {
        grid-template-columns: var(--columns);
      }
    }
    @media (forced-colors: active) {
      .panel {
        border-color: CanvasText;
      }
    }
  `;

  @property({type: Object}) document = null;

  _content(node) {
    return (node.content || []).map(child => this._node(child));
  }

  _text(node) {
    return (node.marks || []).reduce((content, mark) => {
      switch (mark.type) {
        case 'strong':
          return html`<strong>${content}</strong>`;
        case 'em':
          return html`<em>${content}</em>`;
        case 'underline':
          return html`<u>${content}</u>`;
        case 'strike':
          return html`<s>${content}</s>`;
        case 'code':
          return html`<code class="rounded bg-base-200 px-1 font-mono text-sm">${content}</code>`;
        case 'link':
          return /^(https?:\/\/|mailto:)/i.test(mark.attrs?.href || '')
            ? html`<a class="aiux-link" href=${mark.attrs.href} target="_blank" rel="noopener noreferrer"
                >${content}</a
              >`
            : content;
        default:
          return content;
      }
    }, node.text);
  }

  _heading(node) {
    const level = Math.min(Math.max(Number(node.attrs?.level) || 1, 1), 6);
    const sizes = ['text-2xl', 'text-xl', 'text-lg', 'text-base', 'text-sm', 'text-xs'];
    const style = `font-semibold ${sizes[level - 1]}`;
    const content = this._content(node);
    // The page around the preview already uses the first two levels
    switch (level) {
      case 1:
        return html`<h3 class=${style}>${content}</h3>`;
      case 2:
        return html`<h4 class=${style}>${content}</h4>`;
      case 3:
        return html`<h5 class=${style}>${content}</h5>`;
      default:
        return html`<h6 class=${style}>${content}</h6>`;
    }
  }

  _columns(node) {
    const widths = (node.content || []).map(column => `minmax(0, ${Number(column.attrs?.width) || 1}fr)`);
    return html`<div class="columns" style="--columns: ${widths.join(' ')}">
      ${(node.content || []).map(
        column => html`<div class="content min-w-0">${this._content(column)}</div>`
      )}
    </div>`;
  }

  _panel(node) {
    const type = PANEL_ICONS[node.attrs?.panelType] ? node.attrs.panelType : 'info';
    return html`<div class="panel panel-${type} flex gap-3 rounded bg-base-200 p-3">
      <span class="shrink-0">${icon({name: PANEL_ICONS[type], alt: panelLabel(type)})}</span>
      <div class="content min-w-0">${this._content(node)}</div>
    </div>`;
  }

  _node(node) {
    switch (node?.type) {
      case 'text':
        return this._text(node);
      case 'hardBreak':
        return html`<br />`;
      case 'paragraph':
        return html`<p>${this._content(node)}</p>`;
      case 'heading':
        return this._heading(node);
      case 'bulletList':
        return html`<ul>
          ${this._content(node)}
        </ul>`;
      case 'orderedList':
        return html`<ol>
          ${this._content(node)}
        </ol>`;
      case 'listItem':
        return html`<li>${this._content(node)}</li>`;
      case 'blockquote':
        return html`<blockquote>${this._content(node)}</blockquote>`;
      case 'rule':
        return html`<hr class="border-base-300" />`;
      case 'codeBlock':
        return html`<pre
          class="rounded bg-base-200 p-3 font-mono text-sm whitespace-pre-wrap"
        ><code>${this._content(node)}</code></pre>`;
      case 'panel':
        return this._panel(node);
      case 'status':
        return html`<span
          class="aiux-badge aiux-badge-sm aiux-badge-soft ${STATUS_CLASS[node.attrs?.color] ||
          'aiux-badge-neutral'}"
          >${node.attrs?.text}</span
        >`;
      case 'expand':
      case 'nestedExpand':
        return html`<details class="rounded border border-base-300 p-3" open>
          <summary class="cursor-pointer font-medium">
            ${node.attrs?.title || i18n.getMessage('Expandable section')}
          </summary>
          <div class="content mt-2">${this._content(node)}</div>
        </details>`;
      case 'layoutSection':
        return this._columns(node);
      case 'table':
        return html`<div class="overflow-x-auto">
          <table class="aiux-table aiux-table-sm border border-base-300">
            <tbody>
              ${this._content(node)}
            </tbody>
          </table>
        </div>`;
      case 'tableRow':
        return html`<tr>
          ${this._content(node)}
        </tr>`;
      case 'tableHeader':
        return html`<th scope="col" class="bg-base-200 text-start align-top">${this._content(node)}</th>`;
      case 'tableCell':
        return html`<td class="align-top">${this._content(node)}</td>`;
      case undefined:
        return nothing;
      default:
        // Template pages may hold anything Confluence offers
        return node.content?.length
          ? html`<div class="content">${this._content(node)}</div>`
          : html`<span class="rounded border border-dashed border-base-300 px-2 text-sm text-text-secondary"
              >${node.attrs?.text || i18n.getMessage('Shown only in Confluence: {0}', [node.type])}</span
            >`;
    }
  }

  render() {
    return html`<div class="content">${this._content(this.document || {})}</div>`;
  }
}
