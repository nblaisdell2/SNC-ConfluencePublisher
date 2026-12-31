import {i18n} from '@servicenow/aiux/aiux-services';

// Each message must be written out where it is used, or it cannot be translated.

export function statusLabel(status) {
  switch (status) {
    case 'success':
      return i18n.getMessage('Success');
    case 'error':
      return i18n.getMessage('Failed');
    case 'skipped':
      return i18n.getMessage('Skipped');
    case 'queued':
      return i18n.getMessage('Queued');
    case 'in_progress':
      return i18n.getMessage('In progress');
    default:
      return status || '';
  }
}

export function operationLabel(operation) {
  switch (operation) {
    case 'create':
      return i18n.getMessage('Create');
    case 'update':
      return i18n.getMessage('Update');
    default:
      return operation || '';
  }
}

export function problemLabel(problem) {
  switch (problem) {
    case 'inactive':
      return i18n.getMessage('Inactive, so it cannot publish');
    case 'no_blocks':
      return i18n.getMessage('No page content yet');
    case 'no_connection':
      return i18n.getMessage('Connection is missing or incomplete');
    case 'no_condition':
      return i18n.getMessage('No condition, so it cannot publish');
    default:
      return problem;
  }
}

export function recordLabel(record) {
  switch (record?.state) {
    case 'ok':
      return record.label;
    case 'hidden':
      return i18n.getMessage('A record you cannot read');
    case 'missing':
      return i18n.getMessage('Deleted record');
    default:
      return i18n.getMessage('No record');
  }
}

export function panelLabel(type) {
  switch (type) {
    case 'note':
      return i18n.getMessage('Note');
    case 'success':
      return i18n.getMessage('Success');
    case 'warning':
      return i18n.getMessage('Warning');
    case 'error':
      return i18n.getMessage('Error');
    default:
      return i18n.getMessage('Info');
  }
}
