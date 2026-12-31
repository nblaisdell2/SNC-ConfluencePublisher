// The REST API behind the Lux interface.
import {test, describe} from 'node:test';
import assert from 'node:assert/strict';
import {load, textNodes} from './glide.mjs';

const [DEF, CONFIG, BLOCKS, RUNS, LINKS] = ['publishing_definition', 'connection_config', 'content_block', 'publish_run', 'page_link'].map(t => `x_2356682_conflu_0_${t}`);
const USER = {roles: ['x_2356682_conflu_0.user']};
const definition = values => ({
  sys_id: 'def1', name: 'Incidents', active: '1', connection_config: 'cfg1', source_table: 'incident', target_space_key: 'CT', condition: 'active=1',
  title_template: '${number}', mode: 'upsert', match_strategy: 'by_stored_page_id', max_records: '100', take_over_pages: '0', ...values
});
const data = () => ({
  [DEF]: [definition()],
  [CONFIG]: [{sys_id: 'cfg1', name: 'Site', site_url: 'https://s.example', cloud_id: 'c1', oauth_entity: 'o1', default_space_key: 'CT'}],
  [BLOCKS]: [
    {sys_id: 'b1', name: 'Intro', type: 'label', static_value: 'Hi ${number}', order: '10', publishing_definition: 'def1'},
    {sys_id: 'b2', name: 'Line', type: 'divider', order: '20', publishing_definition: 'def1'},
    {sys_id: 'other', name: 'Other', type: 'divider', publishing_definition: 'def2'}
  ],
  [RUNS]: [
    {sys_id: 'r1', publishing_definition: 'def1', source_table: 'incident', source_id: 'inc1', status: 'success', page_id: '9', sys_created_on: '2026-01-01 00:00:00'},
    {sys_id: 'r2', publishing_definition: 'def1', source_table: 'incident', source_id: 'inc2', status: 'error', sys_created_on: '2025-12-30 10:00:00'},
    {sys_id: 'r3', publishing_definition: 'def1', source_table: 'incident', source_id: 'gone', status: 'queued', sys_created_on: '2025-06-01 10:00:00'}
  ],
  [LINKS]: [{sys_id: 'l1', publishing_definition: 'def1'}],
  oauth_entity: [{sys_id: 'o1', name: 'Atlassian', client_id: 'public', client_secret: {value: 'enc', secret: 's3cret'}}],
  incident: [{sys_id: 'inc1', number: 'INC1', active: '1'}, {sys_id: 'inc2', number: 'INC2', active: '1', secret: true}]
});
const body = values => { const rest = definition(values); delete rest.sys_id; return {version: '0', ...rest, active: true, take_over_pages: false}; };

describe('permissions', () => {
  const adminOnly = ['saveDefinition', 'duplicateDefinition', 'deleteDefinition', 'testPublish', 'saveBlocks', 'getCredentials', 'saveConnection', 'deleteConnection', 'testConnection', 'getSpaces'];
  const everyone = ['getOverview', 'getDefinitions', 'getDefinition', 'getMatchCount', 'publishDefinition', 'getBlocks', 'getRuns', 'getProgress', 'getConnections'];
  for (const method of adminOnly) {
    test(`${method} needs the admin role and changes nothing without it`, () => {
      const env = load(data(), undefined, USER);
      const before = structuredClone(env.tables);
      assert.equal(env.api(method, {id: 'def1', body: body()}).status, 403);
      assert.deepEqual(env.tables, before);
    });
  }
  test('definitions show the label of their table', () => {
    const env = load(data());
    const {source_table: table, source_table_label: label} = env.api('getDefinitions', {}).definitions[0];
    assert.equal(table, 'incident');
    assert.equal(label, 'Incident');
  });
  for (const method of everyone) {
    test(`${method} needs the user role`, () => {
      assert.equal(load(data(), undefined, {roles: []}).api(method, {id: 'def1'}).status, 403);
      assert.equal(load(data(), undefined, USER).api(method, {id: 'def1'}).status, 200);
    });
  }
  test('secrets are never returned', () => {
    const env = load(data());
    const text = JSON.stringify([env.api('getCredentials'), env.api('getConnections')]);
    assert.doesNotMatch(text, /s3cret|enc|public/);
    assert.match(text, /Atlassian/);
  });
  test('users see only the name and space of a connection', () => {
    assert.deepEqual(load(data(), undefined, USER).api('getConnections').connections, [{id: 'cfg1', name: 'Site', default_space_key: 'CT'}]);
  });
});

describe('definitions', () => {
  test('creates and updates', () => {
    const env = load(data());
    const created = env.api('saveDefinition', {body: body({name: 'New'})});
    assert.equal(created.name, 'New');
    assert.equal(created.active, true);
    const updated = env.api('saveDefinition', {id: 'def1', body: body({name: 'Renamed'})});
    assert.deepEqual([updated.name, updated.version], ['Renamed', '1']);
  });
  test('refuses to overwrite a newer version', () => {
    const env = load(data());
    env.api('saveDefinition', {id: 'def1', body: body({name: 'First'})});
    assert.equal(env.api('saveDefinition', {id: 'def1', body: body({name: 'Second'})}).status, 409);
    assert.equal(env.tables[DEF][0].name, 'First');
  });
  for (const [name, values, message] of [
    ['a missing condition', {condition: ''}, /Condition is required/], ['an invalid condition', {condition: 'nonsense'}, /not valid/],
    ['an unknown table', {source_table: 'nope'}, /does not exist/], ['an unknown mode', {mode: 'x'}, /Mode/],
    ['a zero limit', {max_records: '0'}, /Max Records/], ['a page address as ID', {parent_page_id: 'https://x'}, /only digits/]
  ]) {
    test(`refuses ${name}`, () => {
      const env = load(data());
      const result = env.api('saveDefinition', {body: body(values)});
      assert.equal(result.status, 400);
      assert.match(result.error, message);
      assert.equal(env.tables[DEF].length, 1);
    });
  }
  test('a copy is inactive and has its own blocks', () => {
    const env = load(data());
    env.tables[BLOCKS].push({sys_id: 'e', name: 'Sec', type: 'expand', order: '30', publishing_definition: 'def1'}, {sys_id: 'in', name: 'In', type: 'divider', order: '40', parent_block: 'e', publishing_definition: 'def1'});
    const copy = env.api('duplicateDefinition', {id: 'def1', body: {}});
    assert.deepEqual([copy.name, copy.active, copy.blocks], ['Copy of Incidents', false, 4]);
    const blocks = env.tables[BLOCKS].filter(b => b.publishing_definition === copy.id);
    assert.equal(blocks[3].parent_block, blocks[2].sys_id);
    assert.equal(env.api('getBlocks', {id: 'def1'}).blocks.length, 4);
  });
  test('deleting keeps finished runs with the name, and nothing of other definitions is touched', () => {
    const env = load(data());
    assert.equal(env.api('deleteDefinition', {id: 'def1'}).deleted, true);
    assert.deepEqual(env.tables[RUNS].map(r => [r.sys_id, r.publishing_definition, r.definition_name]), [['r1', '', 'Incidents'], ['r2', '', 'Incidents']]);
    assert.deepEqual([env.tables[DEF].length, env.tables[LINKS].length, env.tables[BLOCKS].map(b => b.sys_id)], [0, 0, ['other']]);
    assert.equal(env.requests.length, 0);
  });
  test('cannot be deleted while publishing', () => {
    const env = load(data());
    env.tables[RUNS][0].status = 'in_progress';
    assert.equal(env.api('deleteDefinition', {id: 'def1'}).status, 409);
    assert.equal(env.tables[DEF].length, 1);
  });
  test('publishing reports the count, or why it was refused', () => {
    const env = load(data());
    assert.equal(env.api('publishDefinition', {id: 'def1'}).count, 2);
    env.tables[DEF][0].active = '0';
    assert.match(env.api('publishDefinition', {id: 'def1'}).error, /not active/);
  });
});

describe('page designs', () => {
  const setup = () => { const env = load(data()); return {env, ...env.api('getBlocks', {id: 'def1'})}; };
  const saved = env => env.tables[BLOCKS].filter(b => b.publishing_definition === 'def1').sort((a, b) => a.order - b.order);
  test('adds, moves, nests and removes blocks in one save', () => {
    const {env, blocks, version} = setup();
    const result = env.api('saveBlocks', {id: 'def1', body: {version, blocks: [
      {...blocks[0], parent_block: 'new-1', column_index: 1}, {id: 'new-1', name: 'Cols', type: 'layout', layout_type: 'two_equal'}
    ]}});
    assert.equal(result.status, 200);
    const [label, layout] = saved(env);
    assert.equal(saved(env).length, 2);
    assert.deepEqual([label.sys_id, label.parent_block, label.column_index], ['b1', layout.sys_id, '1']);
    assert.notEqual(result.version, version);
  });
  test('saving without changes keeps the version', () => {
    const {env, blocks, version} = setup();
    env.api('saveBlocks', {id: 'def1', body: {version, blocks}});
    const second = env.api('saveBlocks', {id: 'def1', body: {version: env.api('getBlocks', {id: 'def1'}).version, blocks}});
    assert.equal(second.version, env.api('getBlocks', {id: 'def1'}).version);
  });
  test('refuses to overwrite a newer design', () => {
    const {env, blocks, version} = setup();
    env.api('saveBlocks', {id: 'def1', body: {version, blocks: blocks.slice(0, 1)}});
    assert.equal(env.api('saveBlocks', {id: 'def1', body: {version, blocks}}).status, 409);
    assert.equal(saved(env).length, 1);
  });
  for (const [name, blocks, message] of [
    ['a nested layout', [{id: 'new-1', name: 'a', type: 'layout'}, {id: 'new-2', name: 'b', type: 'layout', parent_block: 'new-1'}], /cannot be placed/],
    ['a missing parent', [{id: 'new-1', name: 'a', type: 'divider', parent_block: 'zz'}], /cannot be placed/],
    ['an unknown type', [{id: 'new-1', name: 'a', type: 'script'}], /unknown value/],
    ['a table without columns', [{id: 'new-1', name: 'a', type: 'table'}], /at least one column/],
    ['an invalid condition', [{id: 'new-1', name: 'a', type: 'table', columns: 'number', source_table: 'incident', condition: 'bad'}], /not valid/],
    ['a repeated ID', [{id: 'new-1', name: 'a', type: 'divider'}, {id: 'new-1', name: 'b', type: 'divider'}], /own ID/]
  ]) {
    test(`refuses ${name} before changing anything`, () => {
      const {env, version} = setup();
      const before = structuredClone(env.tables[BLOCKS]);
      assert.match(env.api('saveBlocks', {id: 'def1', body: {version, blocks}}).error, message);
      assert.deepEqual(env.tables[BLOCKS], before);
    });
  }
  test("cannot change another definition's block", () => {
    const {env, version} = setup();
    assert.equal(env.api('saveBlocks', {id: 'def1', body: {version, blocks: [{id: 'other', name: 'Stolen', type: 'divider'}]}}).status, 409);
    assert.equal(env.tables[BLOCKS].find(b => b.sys_id === 'other').name, 'Other');
  });
  test('placeholders are allowed in a condition', () => {
    const {env, version} = setup();
    assert.equal(env.api('saveBlocks', {id: 'def1', body: {version, blocks: [{id: 'new-1', name: 'a', type: 'table', columns: 'number', source_table: 'incident', condition: 'number=${number}'}]}}).status, 200);
  });
  test('duplicate names are refused only with a template page', () => {
    const blocks = ['1', '2'].map(n => ({id: `new-${n}`, name: 'Same', type: 'divider'}));
    const {env, version} = setup();
    env.tables[DEF][0].template_page_id = '5';
    assert.match(env.api('saveBlocks', {id: 'def1', body: {version, blocks}}).error, /same name/);
    env.tables[DEF][0].template_page_id = '';
    assert.equal(env.api('saveBlocks', {id: 'def1', body: {version, blocks}}).status, 200);
  });
});

describe('preview', () => {
  test('shows the saved page to users, and drafts only to admins', () => {
    const user = load(data(), undefined, USER);
    const result = user.api('getPreview', {body: {definition: 'def1', record: 'inc1'}});
    assert.deepEqual([result.title, textNodes(result.document)[0].text, result.hidden], ['INC1', 'Hi INC1', 0]);
    const draft = {definition: 'def1', record: 'inc1', title_template: 'T ${number}', blocks: [{id: 'new-1', name: 'x', type: 'label', static_value: 'Draft'}]};
    assert.equal(user.api('getPreview', {body: draft}).status, 403);
    const admin = load(data()).api('getPreview', {body: draft});
    assert.deepEqual([admin.title, textNodes(admin.document)[0].text], ['T INC1', 'Draft']);
  });
  test('refuses a record the user cannot read', () => {
    const env = load(data());
    assert.equal(env.api('getPreview', {body: {definition: 'def1', record: 'inc2'}}).status, 404);
  });
});

describe('runs and overview', () => {
  test('searches by record and date, with a total', () => {
    const env = load(data());
    assert.deepEqual(env.api('getRuns').runs.map(r => r.id), ['r1', 'r2', 'r3']);
    const page = env.api('getRuns', {query: {limit: '1', offset: '1'}});
    assert.deepEqual([page.runs.map(r => r.id), page.total], [['r2'], 3]);
    assert.deepEqual(env.api('getRuns', {query: {table: 'incident', record: 'inc1'}}).runs.map(r => r.id), ['r1']);
    assert.deepEqual(env.api('getRuns', {query: {from: '2025-12-30', to: '2025-12-30'}}).runs.map(r => r.id), ['r2']);
    assert.equal(env.api('getRuns', {query: {from: 'x'}}).status, 400);
  });
  test('names only records the user can read', () => {
    assert.deepEqual(load(data()).api('getRuns').runs.map(r => r.record), [{state: 'ok', label: 'INC1'}, {state: 'hidden', label: ''}, {state: 'missing', label: ''}]);
  });
  test('overview counts by day, status and definition', () => {
    const env = load(data());
    env.tables[DEF].push(definition({sys_id: 'def3', name: 'Empty', active: '0'}));
    const o = env.api('getOverview', {query: {days: '7'}});
    assert.deepEqual([o.definitions, o.active_definitions, o.pages, o.runs, o.waiting], [2, 1, 1, 2, 1]);
    assert.equal(o.trend.length, 7);
    assert.deepEqual([o.trend[6].day, o.trend[6].success, o.trend[4].error], ['2026-01-01', 1, 1]);
    assert.deepEqual(o.most_used, [{id: 'def1', name: 'Incidents', runs: 2}]);
    assert.deepEqual(o.attention.map(a => a.problem), ['inactive', 'no_blocks']);
    assert.deepEqual(o.failures.map(r => r.id), ['r2']);
  });
  test('progress counts what is waiting and what finished since the start', () => {
    const env = load(data());
    env.tables[RUNS][0].sys_updated_on = '2026-01-01 00:00:00';
    env.tables[RUNS][1].sys_updated_on = '2025-12-30 10:00:00';
    const counts = env.api('getProgress', {query: {definition: 'def1', since: '2026-01-01 00:00:00'}});
    assert.deepEqual(counts, {status: 200, queued: 1, in_progress: 0, success: 1, error: 0, skipped: 0});
  });
  test('retry needs between 1 and 100 runs', () => {
    assert.equal(load(data()).api('retryRuns', {body: {ids: []}}).status, 400);
    assert.equal(load(data()).api('retryRuns', {body: {ids: ['r2']}}).queued, 1);
  });
});

describe('connections', () => {
  const connection = {name: 'New', site_url: 'https://n.example', cloud_id: 'c-2', oauth_entity: 'o1', default_space_key: ''};
  test('creates, and refuses unsafe values', () => {
    const env = load(data());
    assert.equal(env.api('saveConnection', {body: connection}).status, 200);
    assert.match(env.api('saveConnection', {body: {...connection, cloud_id: '../x'}}).error, /Cloud ID/);
    assert.match(env.api('saveConnection', {body: {...connection, site_url: 'javascript:x'}}).error, /https/);
  });
  test('cannot be deleted while in use', () => {
    const env = load(data());
    assert.equal(env.api('deleteConnection', {id: 'cfg1'}).status, 409);
    env.tables[DEF].length = 0;
    assert.equal(env.api('deleteConnection', {id: 'cfg1'}).deleted, true);
    assert.equal(env.tables[CONFIG].length, 0);
  });
});
