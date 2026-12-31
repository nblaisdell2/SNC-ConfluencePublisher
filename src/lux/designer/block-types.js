import {i18n} from '@servicenow/aiux/aiux-services';
import {isPlainList} from './list-source.js';

export const BLOCK_TYPES = [
  'heading',
  'label',
  'bullet_list',
  'numbered_list',
  'table',
  'panel',
  'status',
  'link',
  'code',
  'divider',
  'layout',
  'expand'
];

const ICONS = {
  heading: 'heading-1',
  label: 'text',
  bullet_list: 'list',
  numbered_list: 'numbered-list',
  table: 'table',
  panel: 'note',
  status: 'tag',
  link: 'link',
  code: 'code',
  divider: 'minus',
  layout: 'column-two',
  expand: 'expand'
};

export function blockIcon(type) {
  return ICONS[type] || 'document';
}

export function blockLabel(type) {
  switch (type) {
    case 'heading':
      return i18n.getMessage('Heading');
    case 'label':
      return i18n.getMessage('Text');
    case 'bullet_list':
      return i18n.getMessage('Bullet list');
    case 'numbered_list':
      return i18n.getMessage('Numbered list');
    case 'table':
      return i18n.getMessage('Table');
    case 'panel':
      return i18n.getMessage('Panel');
    case 'status':
      return i18n.getMessage('Status');
    case 'link':
      return i18n.getMessage('Link');
    case 'code':
      return i18n.getMessage('Code');
    case 'divider':
      return i18n.getMessage('Divider');
    case 'layout':
      return i18n.getMessage('Columns');
    case 'expand':
      return i18n.getMessage('Expandable section');
    default:
      return type;
  }
}

/** What a new block contains, so that it can be seen on the page right away. */
export function initialValues(type) {
  switch (type) {
    case 'heading':
      return {static_value: i18n.getMessage('New heading')};
    case 'label':
      return {static_value: i18n.getMessage('New text'), use_formatting: true};
    case 'panel':
      return {static_value: i18n.getMessage('Important information'), use_formatting: true};
    case 'status':
      return {static_value: '${state}', status_color: 'blue'};
    case 'bullet_list':
    case 'numbered_list':
      return {static_value: i18n.getMessage('First item'), use_formatting: true};
    case 'expand':
      return {static_value: i18n.getMessage('More details')};
    default:
      return {};
  }
}

/** What stops a block from being saved, or ''. The server checks the same things. */
export function blockProblem(block, blocks, usesTemplate) {
  if (!block.name.trim()) {
    return i18n.getMessage('Give this block a name.');
  }
  if (usesTemplate && blocks.some(other => other !== block && other.name === block.name)) {
    return i18n.getMessage('Another block has the same name. The template page finds blocks by name.');
  }
  if (block.type === 'table' && !block.columns) {
    return i18n.getMessage('Choose at least one column.');
  }
  if (
    (block.type === 'bullet_list' || block.type === 'numbered_list') &&
    !isPlainList(block) &&
    !(block.source_table && block.columns)
  ) {
    return i18n.getMessage('Enter list items, or choose a table and a field.');
  }
  return '';
}

export function placeLabel(blocks, parentId, column) {
  const parent = blocks.find(block => block.id === parentId);
  if (!parent) {
    return i18n.getMessage('Page');
  }
  return parent.type === 'layout'
    ? i18n.getMessage('Column {0} of {1}', [String(Number(column) + 1), parent.name])
    : i18n.getMessage('Section {0}', [parent.name]);
}
