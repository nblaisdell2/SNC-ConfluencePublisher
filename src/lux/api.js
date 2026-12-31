import {aiuxFetch} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {API_PATH} from './constants.js';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function buildQuery(values = {}) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== '' && value !== undefined && value !== null) {
      params.set(name, value);
    }
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

function parse(data) {
  if (typeof data !== 'string') {
    return data;
  }
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

function toApiError(status, data) {
  // Our own errors are in result.error. ServiceNow's are in error.message.
  return new ApiError(
    data?.result?.error ||
      data?.error?.message ||
      i18n.getMessage('Something went wrong (HTTP {0}).', [String(status)]),
    status
  );
}

async function request(method, path, {query, body} = {}) {
  let response;
  try {
    response = await aiuxFetch(`${API_PATH}${path}${buildQuery(query)}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      ...(body && {body: JSON.stringify(body)})
    });
  } catch (e) {
    // aiuxFetch also throws when ServiceNow answers with an error
    if (e?.response?.status) {
      throw toApiError(e.response.status, parse(e.response.data));
    }
    throw new ApiError(
      i18n.getMessage('ServiceNow could not be reached. Check your connection and try again.'),
      0
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw toApiError(response.status, data);
  }
  return data?.result ?? {};
}

const id = value => encodeURIComponent(value);

export const api = {
  overview: days => request('GET', '/overview', {query: {days}}),

  definitions: () => request('GET', '/definitions'),
  definition: definitionId => request('GET', `/definitions/${id(definitionId)}`),
  saveDefinition: values =>
    values.id
      ? request('PUT', `/definitions/${id(values.id)}`, {body: values})
      : request('POST', '/definitions', {body: values}),
  deleteDefinition: definitionId => request('DELETE', `/definitions/${id(definitionId)}`),
  duplicateDefinition: (definitionId, name) =>
    request('POST', `/definitions/${id(definitionId)}/duplicate`, {body: {name}}),
  matchCount: definitionId => request('GET', `/definitions/${id(definitionId)}/count`),
  publish: definitionId => request('POST', `/definitions/${id(definitionId)}/publish`, {body: {}}),
  testPublish: (definitionId, record) =>
    request('POST', `/definitions/${id(definitionId)}/test`, {body: {record}}),
  blocks: definitionId => request('GET', `/definitions/${id(definitionId)}/blocks`),
  saveBlocks: (definitionId, blocks, version) =>
    request('PUT', `/definitions/${id(definitionId)}/blocks`, {body: {blocks, version}}),
  preview: values => request('POST', '/preview', {body: values}),

  runs: filters => request('GET', '/runs', {query: filters}),
  run: runId => request('GET', `/runs/${id(runId)}`),
  retryRuns: ids => request('POST', '/runs/retry', {body: {ids}}),
  progress: (definition, since) => request('GET', '/progress', {query: {definition, since}}),

  connections: () => request('GET', '/connections'),
  credentials: () => request('GET', '/credentials'),
  saveConnection: values =>
    values.id
      ? request('PUT', `/connections/${id(values.id)}`, {body: values})
      : request('POST', '/connections', {body: values}),
  deleteConnection: connectionId => request('DELETE', `/connections/${id(connectionId)}`),
  testConnection: connectionId =>
    request('POST', `/connections/${id(connectionId)}/test`, {body: {}}),
  spaces: connectionId => request('GET', `/connections/${id(connectionId)}/spaces`)
};
