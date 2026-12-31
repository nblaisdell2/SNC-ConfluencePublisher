import {html, nothing} from 'lit';
import {i18n} from '@servicenow/aiux/aiux-services';
import '@servicenow/aiux/aiux-components-control';

/** Labels go above their fields, so that they are never cut off. */
export const FIELD_LAYOUT = {layout: 'vertical'};

const messages = error => (error ? [{status: 'error', message: error}] : []);

/**
 * Form fields used across the app. `onChange(name, value)` runs when the user leaves the field.
 */
export function textField({name, label, value, error, help, required, maxlength, readonly, type, onChange}) {
  return html`<aiux-control-input
    .fieldLayout=${FIELD_LAYOUT}
    data-field=${name}
    name=${name}
    label=${label}
    type=${type || 'text'}
    .value=${value ?? ''}
    helper-content=${help || ''}
    maxlength=${maxlength || nothing}
    ?required=${required}
    ?readonly=${readonly}
    ?invalid=${Boolean(error)}
    .messages=${messages(error)}
    @AIUX_CONTROL_INPUT#VALUE_CHANGED=${e => onChange(name, e.detail.value ?? '')}
  ></aiux-control-input>`;
}

export function numberField({name, label, value, error, help, required, readonly, locale, onChange}) {
  return html`<aiux-control-number
    .fieldLayout=${FIELD_LAYOUT}
    data-field=${name}
    name=${name}
    label=${label}
    integer
    locale=${locale}
    .value=${String(value ?? '')}
    helper-content=${help || ''}
    ?required=${required}
    ?readonly=${readonly}
    ?invalid=${Boolean(error)}
    .messages=${messages(error)}
    @AIUX_CONTROL_NUMBER#VALUE_CHANGED=${e => onChange(name, e.detail.value ?? '')}
  ></aiux-control-number>`;
}

export function checkboxField({name, label, value, description, readonly, onChange}) {
  return html`<aiux-control-checkbox
    .fieldLayout=${FIELD_LAYOUT}
    data-field=${name}
    name=${name}
    label=${label}
    description=${description || ''}
    ?checked=${value}
    ?readonly=${readonly}
    @AIUX_CONTROL_CHECKBOX#VALUE_CHANGED=${e => onChange(name, e.detail.value === 'true')}
  ></aiux-control-checkbox>`;
}

export function radioField({name, label, value, options, required, readonly, onChange}) {
  return html`<aiux-control-radio-group
    .fieldLayout=${FIELD_LAYOUT}
    data-field=${name}
    name=${name}
    label=${label}
    orientation="vertical"
    .value=${value}
    .options=${options}
    ?required=${required}
    ?readonly=${readonly}
    @AIUX_CONTROL_RADIO_GROUP#VALUE_CHANGED=${e => onChange(name, e.detail.value)}
  ></aiux-control-radio-group>`;
}

/** The packaged choice control only shows choices stored in ServiceNow, so this is a plain list. */
export function selectField({name, label, value, options, error, help, required, readonly, placeholder, onChange}) {
  const helpId = `${name}-help`;
  const errorId = `${name}-error`;
  return html`<div class="flex flex-col gap-1">
    <label class="text-sm text-text-primary" for=${name}>
      ${required ? html`<span class="text-error" aria-hidden="true">*</span>` : nothing} ${label}
    </label>
    <select
      id=${name}
      data-field=${name}
      class="aiux-select w-full ${error ? 'aiux-select-error' : ''}"
      aria-describedby="${helpId} ${errorId}"
      aria-invalid=${error ? 'true' : 'false'}
      ?required=${required}
      ?disabled=${readonly}
      @change=${e => onChange(name, e.target.value)}
    >
      ${placeholder === undefined
        ? nothing
        : html`<option value="" ?selected=${!value}>${placeholder}</option>`}
      ${options.map(
        option =>
          html`<option value=${option.value} ?selected=${option.value === value}>${option.label}</option>`
      )}
    </select>
    <p id=${helpId} class="text-xs text-text-secondary" ?hidden=${!help}>${help || nothing}</p>
    <p id=${errorId} role="alert" class="text-xs text-error">${error || nothing}</p>
  </div>`;
}

export function requiredMessage() {
  return i18n.getMessage('Fill in this field.');
}

/** Move to the first field with a problem, once it has been marked. */
export async function focusFirstError(host, errors) {
  await host.updateComplete;
  for (const field of host.renderRoot.querySelectorAll('[data-field]')) {
    if (errors[field.dataset.field]) {
      field.focus();
      return;
    }
  }
}
