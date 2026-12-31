import {i18n} from '@servicenow/aiux/aiux-services';
import {createBlock, normalize} from './block-tree.js';

// Ready-made page designs. `inside` puts a block in the block with that key.

const text = (key, name, value, more = {}) => ({key, type: 'label', name, static_value: value, use_formatting: true, ...more});
const heading = (key, name, value, more = {}) => ({key, type: 'heading', name, static_value: value, heading_level: '2', ...more});

function incident() {
  return [
    {key: 'summary', type: 'panel', name: i18n.getMessage('Summary'), static_value: '${short_description}', panel_type: 'info'},
    {key: 'facts', type: 'layout', name: i18n.getMessage('Key facts'), layout_type: 'two_equal'},
    text('left', i18n.getMessage('State and priority'), i18n.getMessage('**State:** ${state}\n**Priority:** ${priority}\n**Opened:** ${opened_at}'), {inside: 'facts', column: '0'}),
    text('right', i18n.getMessage('People'), i18n.getMessage('**Caller:** ${caller_id}\n**Assigned to:** ${assigned_to}\n**Group:** ${assignment_group}'), {inside: 'facts', column: '1'}),
    heading('h1', i18n.getMessage('Description heading'), i18n.getMessage('Description')),
    text('description', i18n.getMessage('Description'), '${description}', {use_formatting: false}),
    heading('h2', i18n.getMessage('Resolution heading'), i18n.getMessage('Resolution')),
    text('resolution', i18n.getMessage('Resolution'), '${close_notes}', {use_formatting: false}),
    {key: 'more', type: 'expand', name: i18n.getMessage('Tasks section'), static_value: i18n.getMessage('Incident tasks')},
    {key: 'tasks', type: 'table', name: i18n.getMessage('Tasks'), source_table: 'incident_task', condition: 'incident=${sys_id}', columns: 'number,short_description,state', column_labels: i18n.getMessage('Number,Short description,State'), inside: 'more'}
  ];
}

function change() {
  return [
    {key: 'state', type: 'status', name: i18n.getMessage('State'), static_value: '${state}', status_color: 'blue'},
    {key: 'summary', type: 'panel', name: i18n.getMessage('Summary'), static_value: '${short_description}', panel_type: 'info'},
    {key: 'facts', type: 'layout', name: i18n.getMessage('Key facts'), layout_type: 'two_equal'},
    text('left', i18n.getMessage('Schedule'), i18n.getMessage('**Start:** ${start_date}\n**End:** ${end_date}\n**Risk:** ${risk}'), {inside: 'facts', column: '0'}),
    text('right', i18n.getMessage('People'), i18n.getMessage('**Requested by:** ${requested_by}\n**Assigned to:** ${assigned_to}\n**Group:** ${assignment_group}'), {inside: 'facts', column: '1'}),
    heading('h1', i18n.getMessage('Implementation heading'), i18n.getMessage('Implementation plan')),
    text('plan', i18n.getMessage('Implementation plan'), '${implementation_plan}', {use_formatting: false}),
    heading('h2', i18n.getMessage('Backout heading'), i18n.getMessage('Backout plan')),
    text('backout', i18n.getMessage('Backout plan'), '${backout_plan}', {use_formatting: false}),
    heading('h3', i18n.getMessage('Tasks heading'), i18n.getMessage('Tasks')),
    {key: 'tasks', type: 'table', name: i18n.getMessage('Tasks'), source_table: 'change_task', condition: 'change_request=${sys_id}', columns: 'number,short_description,state,assigned_to', column_labels: i18n.getMessage('Number,Short description,State,Assigned to')}
  ];
}

function problem() {
  return [
    {key: 'summary', type: 'panel', name: i18n.getMessage('Summary'), static_value: '${short_description}', panel_type: 'warning'},
    text('facts', i18n.getMessage('Key facts'), i18n.getMessage('**State:** ${state}\n**Priority:** ${priority}\n**Assigned to:** ${assigned_to}')),
    heading('h1', i18n.getMessage('Description heading'), i18n.getMessage('Description')),
    text('description', i18n.getMessage('Description'), '${description}', {use_formatting: false}),
    heading('h2', i18n.getMessage('Incidents heading'), i18n.getMessage('Related incidents')),
    {key: 'incidents', type: 'table', name: i18n.getMessage('Incidents'), source_table: 'incident', condition: 'problem_id=${sys_id}', columns: 'number,short_description,state', column_labels: i18n.getMessage('Number,Short description,State')}
  ];
}

export function getStarters(table) {
  return [
    {id: 'incident', table: 'incident', label: i18n.getMessage('Incident summary'), title: '${number}: ${short_description}', build: incident},
    {id: 'change', table: 'change_request', label: i18n.getMessage('Change record'), title: '${number}: ${short_description}', build: change},
    {id: 'problem', table: 'problem', label: i18n.getMessage('Problem report'), title: '${number}: ${short_description}', build: problem}
  ].filter(starter => starter.table === table);
}

export function buildStarter(starter, makeId) {
  const ids = {};
  let blocks = [];
  for (const {key, type, name, inside, column = '0', ...values} of starter.build()) {
    ids[key] = makeId();
    blocks = [
      ...blocks,
      createBlock(blocks, ids[key], type, name, {
        ...values,
        parent_block: inside ? ids[inside] : '',
        column_index: column
      })
    ];
  }
  return normalize(blocks);
}
