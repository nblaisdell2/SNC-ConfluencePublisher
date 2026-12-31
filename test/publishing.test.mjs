import {test, describe} from 'node:test';
import assert from 'node:assert/strict';
import {load, textNodes, plain} from './glide.mjs';

const RUNS = 'x_2356682_conflu_0_publish_run';
const LINKS = 'x_2356682_conflu_0_page_link';
const DEF = 'x_2356682_conflu_0_publishing_definition';
const CONFIG = 'x_2356682_conflu_0_connection_config';
const BLOCKS = 'x_2356682_conflu_0_content_block';

const block = values => ({sys_id: `b-${values.type}`, publishing_definition: 'def1', name: 'Block', ...values});
const label = block({type: 'label', static_value: 'Number ${number}'});

function data({definition = {}, config = {}, blocks = [label], links = []} = {}) {
  return {
    [DEF]: [{
      sys_id: 'def1', active: '1', connection_config: 'cfg1', source_table: 'incident', target_space_key: 'CT',
      title_template: '${number}', mode: 'upsert', match_strategy: 'by_title_in_space', condition: 'active=1', ...definition
    }],
    [CONFIG]: [{sys_id: 'cfg1', name: 'Test', cloud_id: 'cloud1', oauth_entity: 'oauth1', ...config}],
    [BLOCKS]: blocks,
    [LINKS]: structuredClone(links),
    [RUNS]: [],
    oauth_entity: [{
      sys_id: 'oauth1', name: 'Confluence Publisher', sys_scope: '73a6e740c1c6a7dbbb25f741942a9994', client_id: 'id',
      client_secret: {value: 'encrypted', secret: 's3cret'}, token_url: 'https://auth.example/token'
    }],
    oauth_entity_profile: [],
    incident: [
      {sys_id: 'inc1', number: 'INC1', active: '1', priority: {value: '1', display: 'Critical'}, notes: '', group: {value: 'g1', display: 'Ops'}},
      {sys_id: 'inc2', number: 'INC2', active: '0', priority: {value: '3', display: 'Low'}, notes: '', group: {value: 'g2', display: 'Dev'}}
    ],
    incident_task: [
      {sys_id: 't1', number: 'TASK1', incident: {value: 'inc1', display: 'INC1'}, 'assigned_to.name': 'Ada', notes: ''},
      {sys_id: 't2', number: 'TASK2', incident: {value: 'inc2', display: 'INC2'}, 'assigned_to.name': 'Bob', notes: ''}
    ]
  };
}

// A healthy Confluence. Pass overrides as 'METHOD part-of-url': reply.
function confluence(overrides = {}) {
  const page = {id: '900', status: 'current', version: {number: 1}, _links: {base: 'https://c.example/wiki', webui: '/p/900'}};
  return ({method, url, body}) => {
    for (const [key, reply] of Object.entries(overrides)) {
      const [m, part] = key.split(' ');
      if (m === method && url.includes(part)) return reply;
    }
    if (url.includes('/token')) return {status: 200, body: {access_token: 't0k'}};
    if (url.includes('/spaces?keys=')) return {status: 200, body: {results: [{id: '55'}]}};
    if (url.includes('/pages?title=')) return {status: 200, body: {results: []}};
    if (method === 'POST' || method === 'PUT') return {status: 200, body: {...page, version: {number: body.version?.number ?? 1}}};
    return {status: 404, body: {errors: [{status: 404, title: 'Not Found'}]}};
  };
}
const writes = env => env.requests.filter(r => /pages/.test(r.url) && r.method !== 'GET');
const runs = env => env.tables[RUNS];

describe('unchanged behavior', () => {
  test('creates a page for each matching record and records the link and run', () => {
    const env = load(data(), confluence());
    env.publisher().publish('def1');
    assert.equal(writes(env).length, 1);
    const {body, method} = writes(env)[0];
    assert.equal(method, 'POST');
    assert.equal(body.title, 'INC1');
    assert.equal(body.spaceId, '55');
    assert.deepEqual(textNodes(JSON.parse(body.body.value)).map(n => n.text), ['Number INC1']);
    assert.equal(runs(env)[0].status, 'success');
    assert.equal(runs(env)[0].page_url, 'https://c.example/wiki/p/900');
    assert.equal(env.tables[LINKS][0].confluence_page_id, '900');
  });

  test('updates the page found by title with the next version', () => {
    const env = load(data(), confluence({'GET /pages?title=': {status: 200, body: {results: [{id: '7', version: {number: 4}}]}}}));
    env.publisher().publish('def1');
    assert.equal(writes(env)[0].method, 'PUT');
    assert.equal(writes(env)[0].body.version.number, 5);
  });

  test('fills a template with blocks and field values', () => {
    const template = {type: 'doc', version: 1, content: [
      {type: 'heading', attrs: {level: 1}, content: [{type: 'text', text: 'P: ${priority}'}]},
      {type: 'paragraph', content: [{type: 'text', text: '${Block}'}]}
    ]};
    const env = load(data({definition: {template_page_id: '77'}}),
      confluence({'GET /pages/77': {status: 200, body: {body: {atlas_doc_format: {value: JSON.stringify(template)}}}}}));
    env.publisher().publish('def1');
    assert.deepEqual(textNodes(JSON.parse(writes(env)[0].body.body.value)).map(n => n.text), ['P: Critical', 'Number INC1']);
  });

  test('builds each block type', () => {
    const env = load(data({blocks: [
      block({type: 'code', static_value: 'x = 1', code_language: 'python'}),
      block({type: 'link', static_value: 'Docs|https://d.example'}),
      block({type: 'bullet_list', static_value: 'a\n\nb'}),
      block({type: 'panel', static_value: 'hi'}),
      block({type: 'status', static_value: '${priority}'})
    ]}));
    const doc = plain(env.builder().buildDocument('def1', env.record('incident', 'inc1')));
    assert.deepEqual(doc.content.map(n => n.type), ['codeBlock', 'paragraph', 'bulletList', 'panel', 'paragraph']);
    assert.equal(doc.content[1].content[0].marks[0].attrs.href, 'https://d.example');
    assert.equal(doc.content[2].content.length, 2);
    assert.equal(doc.content[4].content[0].attrs.text, 'Critical');
  });
});

describe('fix 1: block filters', () => {
  for (const type of ['table', 'bullet_list']) {
    test(`${type} block only includes rows matching its condition`, () => {
      const env = load(data({blocks: [block({type, source_table: 'incident_task', columns: 'number', condition: 'incident=${sys_id}', max_rows: '50'})]}));
      const doc = env.builder().buildDocument('def1', env.record('incident', 'inc1'));
      const texts = textNodes(doc).map(n => n.text);
      assert.ok(texts.includes('TASK1'));
      assert.ok(!texts.includes('TASK2'));
    });
  }
  test('placeholders in a condition use stored values, not display values', () => {
    const env = load(data({blocks: [block({type: 'table', source_table: 'incident', columns: 'number', condition: 'group=${group}'})]}));
    const texts = textNodes(env.builder().buildDocument('def1', env.record('incident', 'inc1'))).map(n => n.text);
    assert.deepEqual(texts, ['number', 'INC1']);
  });
  test('a caret in a value cannot add query terms', () => {
    const tables = data({blocks: [block({type: 'table', source_table: 'incident_task', columns: 'number', condition: 'number=${notes}'})]});
    tables.incident[0].notes = 'x^number=TASK1';
    const env = load(tables);
    assert.deepEqual(textNodes(env.builder().buildDocument('def1', env.record('incident', 'inc1'))).map(n => n.text), ['number']);
  });
});

test('fix 2: columns can be related fields', () => {
  const env = load(data({blocks: [block({type: 'table', source_table: 'incident_task', columns: 'number,assigned_to.name', condition: 'number=TASK1'})]}));
  // Related fields are only reachable through getElement.
  const gr = env.record('incident', 'inc1');
  const proto = Object.getPrototypeOf(gr);
  const original = proto.getDisplayValue;
  proto.getDisplayValue = function (f) { return f.includes('.') ? null : original.call(this, f); };
  assert.ok(textNodes(env.builder().buildDocument('def1', gr)).some(n => n.text === 'Ada'));
});

describe('fix 3: no empty text nodes', () => {
  const empties = doc => textNodes(doc).filter(n => !n.text);
  test('in blocks', () => {
    const env = load(data({blocks: [
      block({type: 'label', static_value: '${notes}'}),
      block({type: 'panel', static_value: ''}),
      block({type: 'code', code_source_field: 'notes'}),
      block({type: 'link', static_value: '|https://d.example'}),
      block({type: 'table', source_table: 'incident_task', columns: 'number,notes', column_labels: 'Number,'}),
      block({type: 'bullet_list', source_table: 'incident_task', columns: 'notes'})
    ]}));
    assert.deepEqual(empties(env.builder().buildDocument('def1', env.record('incident', 'inc1'))), []);
  });
  test('in templates', () => {
    const env = load(data());
    const template = {type: 'doc', content: [{type: 'paragraph', content: [{type: 'text', text: '${notes}'}, {type: 'text', text: 'kept'}]}]};
    const doc = env.builder().resolveTemplateDocument(template, {}, env.record('incident', 'inc1'));
    assert.deepEqual(textNodes(doc).map(n => n.text), ['kept']);
  });
});

describe('fixes 4-6: failures never create or overwrite pages', () => {
  const link = [{sys_id: 'l1', source_table: 'incident', source_id: 'inc1', publishing_definition: 'def1', confluence_page_id: '7'}];
  const down = {status: 503, body: 'unavailable'};
  const stored = {definition: {match_strategy: 'by_stored_page_id'}, links: link};

  const failures = {
    'template cannot be fetched': [{definition: {template_page_id: '77'}}, {'GET /pages/77': down}, /template/i],
    'title search fails': [{}, {'GET /pages?title=': down}, /503/],
    'stored page lookup fails': [stored, {'GET /pages/7': down}, /503/],
    'definition is inactive': [{definition: {active: '0'}}, {}, /not active/i],
    'connection has no Cloud ID': [{config: {cloud_id: ''}}, {}, /Cloud ID/],
    'connection has no OAuth credentials': [{config: {oauth_entity: ''}}, {}, /OAuth/],
    'space is not found': [{}, {'GET /spaces?keys=': {status: 200, body: {results: []}}}, /space/i],
    'token request is refused': [{}, {'POST /token': {status: 401, body: {error: 'access_denied'}}}, /401/]
  };
  for (const [name, [tables, http, message]] of Object.entries(failures)) {
    test(`button: ${name}`, () => {
      const env = load(data(tables), confluence(http));
      env.publisher().publish('def1');
      assert.equal(writes(env).length, 0);
      assert.equal(env.messages.error.length, 1);
      assert.equal(runs(env).length, 1);
      assert.equal(runs(env)[0].status, 'error');
      assert.match(runs(env)[0].error_message, message);
    });
    test(`flow: ${name}`, () => {
      const env = load(data(tables), confluence(http));
      const result = env.publisher().publishRecord('def1', 'incident', 'inc1');
      assert.equal(writes(env).length, 0);
      assert.equal(result.status, 'error');
      assert.match(result.error_message, message);
      assert.equal(runs(env).length, 1);
      assert.equal(runs(env)[0].source_id, 'inc1');
    });
  }

  for (const [name, reply] of Object.entries({
    'deleted (404)': {status: 404, body: {}},
    'in the trash': {status: 200, body: {id: '7', status: 'trashed', version: {number: 3}}}
  })) {
    test(`a stored page that is ${name} is created again`, () => {
      const env = load(data(stored), confluence({'GET /pages/7': reply}));
      env.publisher().publish('def1');
      assert.equal(writes(env)[0]?.method, 'POST');
    });
  }
});

describe('publishRecord', () => {
  test('returns the published page', () => {
    const env = load(data(), confluence());
    assert.deepEqual(plain(env.publisher().publishRecord('def1', 'incident', 'inc1')),
      {status: 'success', page_id: '900', page_url: 'https://c.example/wiki/p/900', error_message: ''});
  });
  test('reports a skip', () => {
    const env = load(data({definition: {mode: 'update'}}), confluence());
    assert.equal(env.publisher().publishRecord('def1', 'incident', 'inc1').status, 'skipped');
    assert.equal(runs(env)[0].status, 'skipped');
  });
  test('reports a missing source record', () => {
    const env = load(data(), confluence());
    assert.match(env.publisher().publishRecord('def1', 'incident', 'nope').error_message, /not found/);
  });
  test("reports Confluence's own error text", () => {
    const env = load(data(), confluence({'POST /pages': {status: 400, body: {errors: [{title: 'Title already exists'}]}}}));
    assert.equal(env.publisher().publishRecord('def1', 'incident', 'inc1').error_message, 'Title already exists');
  });
  test('uses the OAuth credentials chosen on the connection', () => {
    const tables = data({config: {oauth_entity: 'oauth2'}});
    tables.oauth_entity.push({sys_id: 'oauth2', name: 'Other', client_id: 'id2', client_secret: {value: 'e', secret: 's2'}, token_url: 'https://auth.example/token'});
    const env = load(tables, confluence());
    env.publisher().publishRecord('def1', 'incident', 'inc1');
    assert.equal(env.requests[0].body.client_id, 'id2');
  });
});
