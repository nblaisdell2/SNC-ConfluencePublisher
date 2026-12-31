import {i18n} from '@servicenow/aiux/aiux-services';
import {requiredMessage} from './fields.js';
import {isPageId} from './page-id.js';

export const NEW_DEFINITION = {
  name: '',
  source_table: '',
  condition: '',
  connection_config: '',
  target_space_key: '',
  parent_page_id: '',
  template_page_id: '',
  title_template: '',
  version_message_template: '',
  mode: 'upsert',
  match_strategy: 'by_stored_page_id',
  max_records: '100',
  take_over_pages: false,
  active: false
};

/** The fields of each group, in the order they are shown. */
export const SECTIONS = {
  records: ['name', 'source_table', 'condition'],
  destination: ['connection_config', 'target_space_key', 'parent_page_id'],
  page: ['title_template', 'template_page_id'],
  behavior: ['mode', 'match_strategy', 'take_over_pages', 'max_records', 'version_message_template', 'active']
};

const REQUIRED = [
  'name',
  'source_table',
  'condition',
  'connection_config',
  'target_space_key',
  'title_template'
];

/** Problems by field name, for the given fields. The server checks everything again. */
export function checkDefinition(values, fields = Object.values(SECTIONS).flat()) {
  const errors = {};
  for (const field of fields) {
    const value = String(values[field] ?? '').trim();
    if (REQUIRED.includes(field) && !value) {
      errors[field] = requiredMessage();
    } else if (field === 'max_records' && !/^[1-9]\d{0,4}$/.test(value)) {
      errors[field] = i18n.getMessage('Enter a whole number from 1 to 99999.');
    } else if ((field === 'parent_page_id' || field === 'template_page_id') && !isPageId(value)) {
      errors[field] = i18n.getMessage('Paste a link to a Confluence page, or its number.');
    }
  }
  return errors;
}

export function modeOptions() {
  return [
    {value: 'upsert', displayValue: i18n.getMessage('Create new pages and update existing ones')},
    {value: 'create', displayValue: i18n.getMessage('Only create new pages')},
    {value: 'update', displayValue: i18n.getMessage('Only update existing pages')}
  ];
}

export function matchOptions() {
  return [
    {
      value: 'by_stored_page_id',
      displayValue: i18n.getMessage('Use the page this definition created earlier')
    },
    {
      value: 'by_title_in_space',
      displayValue: i18n.getMessage('Look for a page with the same title in the space')
    }
  ];
}

export function optionLabel(options, value) {
  return options.find(option => option.value === value)?.displayValue || value;
}
