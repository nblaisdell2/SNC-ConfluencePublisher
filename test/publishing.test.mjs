import {test, describe} from 'node:test';
import assert from 'node:assert/strict';
import {load, textNodes, plain} from './glide.mjs';

const RUNS = 'x_2356682_conflu_0_publish_run';
const LINKS = 'x_2356682_conflu_0_page_link';
const DEF = 'x_2356682_conflu_0_publishing_definition';
const CONFIG = 'x_2356682_conflu_0_connection_config';
const BLOCKS = 'x_2356682_conflu_0_content_block';

const block = values => ({sys_id: `b-${values.type}`, publishing_definition: 'def1', name: 'Block', ...values});
const link = [{sys_id: 'l1', source_table: 'incident', source_id: 'inc1', publishing_definition: 'def1', confluence_page_id: '7'}];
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
// What the button does, including the background work
const publish = env => { env.publisher().publish('def1'); env.runQueue(); };

describe('unchanged behavior', () => {
  test('creates a page for each matching record and records the link and run', () => {
    const env = load(data(), confluence());
    publish(env);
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
    const env = load(data({links: link}), confluence({'GET /pages?title=': {status: 200, body: {results: [{id: '7', version: {number: 4}}]}}}));
    publish(env);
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
    publish(env);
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

describe('block settings', () => {
  const build = blocks => {
    const env = load(data({blocks}));
    return plain(env.builder().buildDocument('def1', env.record('incident', 'inc1'))).content;
  };
  test('blocks follow Order, then creation; blocks without an order come first', () => {
    const at = (text, order, sys_created_on) => block({type: 'label', static_value: text, order, sys_created_on});
    const content = build([at('d', '100', '2'), at('c', '100', '1'), at('b', '20', '3'), at('a', undefined, '4')]);
    assert.deepEqual(content.map(n => n.content[0].text), ['a', 'b', 'c', 'd']);
  });
  test('panel type and status color have their own fields and defaults', () => {
    const colors = blocks => build(blocks).map(n => n.attrs?.panelType ?? n.content[0].attrs.color);
    assert.deepEqual(colors([block({type: 'panel', static_value: 'x', panel_type: 'error'}), block({type: 'status', static_value: 'x', status_color: 'red'})]), ['error', 'red']);
    assert.deepEqual(colors([block({type: 'panel', static_value: 'x', code_language: 'python'}), block({type: 'status', static_value: 'x', code_language: 'sql'})]), ['info', 'neutral']);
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
  const down = {status: 500, body: 'unavailable'};
  const stored = {definition: {match_strategy: 'by_stored_page_id'}, links: link};

  const failures = {
    'template cannot be fetched': [{definition: {template_page_id: '77'}}, {'GET /pages/77': down}, /template/i],
    'title search fails': [{}, {'GET /pages?title=': down}, /500/],
    'stored page lookup fails': [stored, {'GET /pages/7': down}, /500/],
    'definition is inactive': [{definition: {active: '0'}}, {}, /not active/i],
    'connection has no Cloud ID': [{config: {cloud_id: ''}}, {}, /Cloud ID/],
    'connection has no OAuth credentials': [{config: {oauth_entity: ''}}, {}, /OAuth/],
    'space is not found': [{}, {'GET /spaces?keys=': {status: 200, body: {results: []}}}, /space/i],
    'token request is refused': [{}, {'POST /token': {status: 401, body: {error: 'access_denied'}}}, /401/]
  };
  for (const [name, [tables, http, message]] of Object.entries(failures)) {
    test(`button: ${name}`, () => {
      const env = load(data(tables), confluence(http));
      publish(env);
      assert.equal(writes(env).length, 0);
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
      publish(env);
      assert.equal(writes(env)[0]?.method, 'POST');
    });
  }
});

describe('bulk publish limits', () => {
  const refusals = {
    'no condition': [{condition: ''}, /Set a Condition/],
    'an empty condition from the condition builder': [{condition: '^EQ'}, /Set a Condition/],
    'an invalid condition': [{condition: 'active=1^nonsense'}, /not valid/],
    'more records than Max Records': [{condition: 'sys_scope=', max_records: '1'}, /more than 1 records/],
    'no source table': [{source_table: ''}, /Source Table/]
  };
  for (const [name, [definition, message]] of Object.entries(refusals)) {
    test(`refuses ${name}`, () => {
      const env = load(data({definition}), confluence());
      publish(env);
      assert.equal(env.requests.length, 0);
      assert.match(env.messages.error[0], message);
      assert.deepEqual(runs(env).map(r => r.status), ['error']);
      assert.throws(() => env.publisher().countRecords('def1'), message);
    });
  }
  test('Max Records is inclusive and defaults to 100', () => {
    const tables = data({definition: {condition: 'active=1'}});
    tables.incident = Array.from({length: 100}, (_, i) => ({sys_id: `i${i}`, number: `N${i}`, active: '1'}));
    const env = load(tables, confluence());
    assert.equal(env.publisher().countRecords('def1'), 100);
    tables.incident.push({sys_id: 'extra', number: 'X', active: '1'});
    assert.throws(() => env.publisher().countRecords('def1'), /more than 100/);
  });
  test('an invalid content block condition stops the page', () => {
    const env = load(data({blocks: [block({type: 'table', source_table: 'incident_task', columns: 'number', condition: 'nonsense'})]}), confluence());
    assert.match(env.publisher().publishRecord('def1', 'incident', 'inc1').error_message, /content block "Block"/);
    assert.equal(writes(env).length, 0);
  });
});

describe('background publishing', () => {
  const many = n => {
    const tables = data();
    tables.incident = Array.from({length: n}, (_, i) => ({sys_id: `i${i}`, number: `N${i}`, active: '1'}));
    return tables;
  };
  test('the button only queues runs', () => {
    const env = load(data(), confluence());
    env.publisher().publish('def1');
    assert.equal(env.requests.length, 0);
    assert.deepEqual(runs(env).map(r => r.status), ['queued']);
    assert.deepEqual([...env.events], ['def1']);
  });
  test('works through several batches, publishing each record once', () => {
    const env = load(many(45), confluence());
    publish(env);
    assert.equal(writes(env).length, 45);
    assert.equal(new Set(writes(env).map(w => w.body.title)).size, 45);
    assert.equal(runs(env).length, 45);
    assert.ok(runs(env).every(r => r.status === 'success'));
  });
  test('pressing the button twice does not publish twice', () => {
    const env = load(data(), confluence());
    env.publisher().publish('def1');
    publish(env);
    assert.equal(writes(env).length, 1);
    assert.equal(runs(env).length, 1);
  });
  test('a lost event is picked up by the scheduled job', () => {
    const env = load(data(), confluence());
    env.publisher().publish('def1');
    env.events.length = 0;
    env.later(5);
    assert.equal(runs(env)[0].status, 'success');
  });
  test('an interrupted run becomes an error, but a recent one is left alone', () => {
    const env = load(data(), confluence());
    const run = (sys_id, sys_updated_on) => ({sys_id, publishing_definition: 'def1', status: 'in_progress', sys_updated_on});
    runs(env).push(run('old', '2025-12-31 23:00:00'), run('new', '2026-01-01 00:00:00'));
    env.later(1);
    assert.deepEqual(runs(env).map(r => r.status), ['error', 'in_progress']);
  });
  test('a definition turned off after queueing publishes nothing', () => {
    const env = load(data(), confluence());
    env.publisher().publish('def1');
    env.tables[DEF][0].active = '0';
    env.runQueue();
    assert.equal(writes(env).length, 0);
    assert.match(runs(env)[0].error_message, /not active/);
  });
  test('custom ADF runs immediately', () => {
    const env = load(data(), confluence());
    env.publisher().publish('def1', {type: 'doc', content: [{type: 'paragraph', content: [{type: 'text', text: 'Hi ${number}'}]}]});
    assert.deepEqual(textNodes(JSON.parse(writes(env)[0].body.body.value)).map(n => n.text), ['Hi INC1']);
    assert.equal(env.events.length, 0);
  });

  test('stops at the first busy reply, then finishes later', () => {
    let busy = true;
    const healthy = confluence();
    const env = load(many(3), r => (busy && r.method === 'POST' && r.url.includes('/pages') ? {status: 429, body: ''} : healthy(r)));
    publish(env);
    assert.equal(writes(env).length, 1);
    assert.deepEqual(runs(env).map(r => [r.status, r.retry_count ?? '']), [['queued', '1'], ['queued', ''], ['queued', '']]);
    busy = false;
    env.later(5);
    assert.ok(runs(env).every(r => r.status === 'success' && !r.error_message && !r.next_attempt));
    assert.equal(writes(env).length, 4);
  });
  test('gives up after three retries', () => {
    const env = load(data(), confluence({'POST /pages': {status: 503, body: ''}}));
    publish(env);
    for (let i = 0; i < 6; i++) env.later(10);
    assert.equal(writes(env).length, 4);
    assert.equal(runs(env)[0].status, 'error');
    assert.match(runs(env)[0].error_message, /503/);
  });
  test('waits as long as Confluence asks, up to an hour', () => {
    const env = load(data(), confluence({'POST /pages': {status: 429, body: '', headers: {'Retry-After': '1200'}}}));
    publish(env);
    assert.equal(runs(env)[0].next_attempt, '2026-01-01 00:20:00');
    env.later(10);
    assert.equal(writes(env).length, 1);
    env.later(11);
    assert.equal(writes(env).length, 2);
  });
  for (const [name, http] of Object.entries({
    'the token service': {'POST /token': {status: 503, body: ''}},
    'the page lookup': {'GET /pages?title=': {status: 429, body: ''}}
  })) {
    test(`a flow is queued for a retry when ${name} is busy`, () => {
      const env = load(data(), confluence(http));
      assert.equal(env.publisher().publishRecord('def1', 'incident', 'inc1').status, 'queued');
      assert.equal(writes(env).length, 0);
      delete http[Object.keys(http)[0]];
      env.later(5);
      assert.equal(runs(env).length, 1);
      assert.equal(runs(env)[0].status, 'success');
    });
  }
});

describe('expired tokens', () => {
  test('a rejected token is replaced once', () => {
    let issued = 0;
    const healthy = confluence();
    const env = load(data(), r => {
      if (r.url.includes('/token')) issued++;
      return issued === 1 && r.method === 'POST' && r.url.includes('/pages') ? {status: 401, body: ''} : healthy(r);
    });
    assert.equal(env.publisher().publishRecord('def1', 'incident', 'inc1').status, 'success');
    assert.equal(issued, 2);
  });
  test('a second rejection is an error, not a loop', () => {
    const env = load(data(), confluence({'POST /pages': {status: 401, body: ''}}));
    assert.equal(env.publisher().publishRecord('def1', 'incident', 'inc1').status, 'error');
    assert.equal(writes(env).length, 2);
  });
});

describe('pages the app did not create', () => {
  const found = {'GET /pages?title=': {status: 200, body: {results: [{id: '7', version: {number: 4}}]}}};
  const attempt = tables => {
    const env = load(data(tables), confluence(found));
    return {env, result: env.publisher().publishRecord('def1', 'incident', 'inc1')};
  };
  test('are not overwritten', () => {
    const {env, result} = attempt({});
    assert.equal(writes(env).length, 0);
    assert.match(result.error_message, /was not published by this definition/);
  });
  test('are replaced when the definition allows it', () => {
    const {env} = attempt({definition: {take_over_pages: '1'}});
    assert.equal(writes(env)[0].method, 'PUT');
  });
  test("another record's page is never replaced", () => {
    const {env, result} = attempt({definition: {take_over_pages: '1'}, links: [{...link[0], source_id: 'inc2'}]});
    assert.equal(writes(env).length, 0);
    assert.match(result.error_message, /another published record/);
  });
  test('are skipped in Create mode', () => {
    assert.equal(attempt({definition: {mode: 'create'}}).result.status, 'skipped');
  });
  test('stored page ID is the default way to match', () => {
    const {env} = attempt({definition: {match_strategy: ''}});
    assert.ok(!env.requests.some(r => r.url.includes('title=')));
    assert.equal(writes(env)[0].method, 'POST');
  });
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

describe('retry', () => {
  const failed = values => ({sys_id: 'r1', publishing_definition: 'def1', source_table: 'incident', source_id: 'inc1', status: 'error', retry_count: '3', error_message: 'x', ...values});
  const retry = (run, options) => {
    const env = load(data(options), confluence());
    env.tables[RUNS].push(...[run].flat());
    return {env, result: plain(env.publisher().retryRuns(['r1']))};
  };
  test('publishes a failed run again and updates the same run', () => {
    const {env, result} = retry(failed());
    assert.deepEqual(result, {queued: 1, refused: []});
    env.runQueue();
    assert.equal(runs(env).length, 1);
    assert.equal(runs(env)[0].status, 'success');
    assert.equal(runs(env)[0].error_message, '');
  });
  for (const [name, run, reason, options] of [
    ['a successful run', failed({status: 'success'}), /Only failed/],
    ['custom content', failed({custom_content: '1'}), /came from a script/],
    ['a run without a record', failed({source_id: ''}), /before it reached a record/],
    ['an inactive definition', failed(), /not active/, {definition: {active: '0'}}],
    ['a record that is already waiting', [failed(), failed({sys_id: 'r2', status: 'queued'})], /already waiting/]
  ]) {
    test(`refuses ${name}`, () => {
      const {env, result} = retry(run, options);
      assert.equal(result.queued, 0);
      assert.match(result.refused[0].reason, reason);
      assert.equal(env.events.length, 0);
    });
  }
  test('runs with custom content are marked', () => {
    const env = load(data(), confluence({'POST /pages': {status: 400, body: {}}}));
    env.publisher().publish('def1', {type: 'doc', version: 1, content: []});
    assert.equal(runs(env)[0].custom_content, 'true');
    publish(env);
    assert.ok(!runs(env)[1].custom_content);
  });
});

describe('test publish', () => {
  test('publishes one record of an inactive definition', () => {
    const env = load(data({definition: {active: '0'}}), confluence());
    assert.equal(env.publisher().testPublish('def1', 'inc1').status, 'success');
    assert.equal(writes(env).length, 1);
  });
  test('refuses a record outside the condition, or one the user cannot read', () => {
    const env = load(data(), confluence());
    env.tables.incident[0].secret = true;
    for (const id of ['inc1', 'inc2']) assert.match(env.publisher().testPublish('def1', id).error_message, /matches the condition/);
    assert.equal(writes(env).length, 0);
  });
  test('reports a busy Confluence instead of queueing', () => {
    for (const key of ['GET /spaces?keys=', 'POST /pages']) {
      const env = load(data(), confluence({[key]: {status: 429, body: {}}}));
      assert.equal(env.publisher().testPublish('def1', 'inc1').status, 'error');
      assert.equal(runs(env)[0].status, 'error');
    }
  });
});

describe('connections', () => {
  test('a working connection', () => {
    const env = load(data({config: {default_space_key: 'CT'}}), confluence({'GET /spaces?limit=1': {status: 200, body: {results: []}}}));
    assert.deepEqual(plain(env.publisher().testConnection('cfg1')), {ok: true, message: 'Connected. Space "CT" was found.'});
  });
  test('refused credentials', () => {
    const env = load(data(), confluence({'POST /token': {status: 401, body: {}}}));
    const result = env.publisher().testConnection('cfg1');
    assert.equal(result.ok, false);
    assert.match(result.message, /refused the OAuth credentials/);
  });
  test('lists the spaces on every page', () => {
    const env = load(data(), confluence({
      'GET cursor=2': {status: 200, body: {results: [{key: 'B', name: 'Beta', id: '2'}]}},
      'GET /spaces?limit=250': {status: 200, body: {results: [{key: 'A', name: 'Alpha', id: '1'}], _links: {next: '/wiki/api/v2/spaces?cursor=2'}}}
    }));
    assert.deepEqual(plain(env.publisher().listSpaces('cfg1')), [{key: 'A', name: 'Alpha'}, {key: 'B', name: 'Beta'}]);
  });
});

test('${...} in code reaches Confluence unchanged', () => {
  const env = load(data({blocks: [block({type: 'code', static_value: 'log(`${number} ${name}`)'})]}), confluence());
  assert.equal(env.publisher().publishRecord('def1', 'incident', 'inc1').status, 'success');
  assert.match(JSON.stringify(env.requests.map(r => r.body?.body?.value ?? '')), /log\(`INC1 \$\{name\}`\)/);
});
