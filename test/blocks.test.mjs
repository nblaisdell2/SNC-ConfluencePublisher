// The block types, formatting and read checks added for the Lux interface.
import {test, describe} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load, textNodes, plain} from './glide.mjs';

const BLOCKS = 'x_2356682_conflu_0_content_block';
const tables = (extra = {}) => ({
  incident: [{sys_id: 'inc1', number: 'INC1', title: '**not bold** [x](https://evil.example)', lines: 'one\ntwo', code: 'secret()', site: 'https://ok.example', bad: 'javascript:alert(1)', ...extra}],
  incident_task: [
    {sys_id: 't1', number: 'TASK1', incident: 'inc1', note: 'visible'},
    {sys_id: 't2', number: 'TASK2', incident: 'inc1', note: 'hidden', secret: true},
    {sys_id: 't3', number: 'TASK3', incident: 'inc1', note: 'field', unreadable: ['note']}
  ],
  [BLOCKS]: []
});
let id = 0;
const block = (type, values = {}) => ({sys_id: `b${++id}`, name: `Block ${id}`, publishing_definition: 'def1', type, ...values});

function build(blocks, {options, record} = {}) {
  const env = load(tables(record));
  const builder = env.builder(options);
  const doc = plain(builder.buildDocument('def1', env.record('incident', 'inc1'), blocks));
  return {content: doc.content, hidden: builder.hidden};
}
const inline = (text, options) => build([block('label', {static_value: text, use_formatting: true})], options).content[0].content;

describe('new block types', () => {
  test('heading, divider and numbered list', () => {
    const {content} = build([block('heading', {static_value: '${number}', heading_level: '3'}), block('divider'), block('numbered_list', {static_value: 'a\nb'})]);
    assert.deepEqual(content[0], {type: 'heading', attrs: {level: 3}, content: [{type: 'text', text: 'INC1'}]});
    assert.deepEqual(content[1], {type: 'rule'});
    assert.equal(content[2].type, 'orderedList');
    assert.equal(content[2].content.length, 2);
  });
  test('heading level stays within 1 to 6', () => {
    assert.deepEqual(build([block('heading', {heading_level: '9'}), block('heading', {heading_level: ''})]).content.map(n => n.attrs.level), [6, 2]);
  });
  test('saved and unsaved blocks give the same page', () => {
    const blocks = [block('heading', {static_value: 'A', order: '1'}), block('label', {static_value: '${number}', order: '2'})];
    const env = load({...tables(), [BLOCKS]: blocks});
    assert.deepEqual(plain(env.builder().buildDocument('def1', env.record('incident', 'inc1'))).content, build(blocks).content);
  });
});

describe('columns and sections', () => {
  test('blocks go into their column, and empty columns stay valid', () => {
    const layout = block('layout', {layout_type: 'three_equal'});
    const {content} = build([layout,
      block('label', {static_value: 'left', parent_block: layout.sys_id, column_index: '0'}),
      block('label', {static_value: 'right', parent_block: layout.sys_id, column_index: '2'})]);
    assert.equal(content.length, 1);
    assert.deepEqual(content[0].content.map(c => textNodes(c).map(n => n.text).join()), ['left', '', 'right']);
    assert.ok(content[0].content.every(c => c.type === 'layoutColumn' && c.content.length === 1 && c.attrs.width === 33.33));
  });
  test('blocks from a removed column move to the last one', () => {
    const layout = block('layout', {layout_type: 'wide_left'});
    const {content} = build([layout, block('label', {static_value: 'x', parent_block: layout.sys_id, column_index: '2'})]);
    assert.equal(textNodes(content[0].content[1])[0].text, 'x');
  });
  test('an expandable section can sit in a column', () => {
    const layout = block('layout');
    const expand = block('expand', {static_value: 'More ${number}', parent_block: layout.sys_id});
    const {content} = build([layout, expand, block('divider', {parent_block: expand.sys_id})]);
    assert.deepEqual(content[0].content[0].content, [{type: 'expand', attrs: {title: 'More INC1'}, content: [{type: 'rule'}]}]);
  });
  test('blocks in a place Confluence does not allow stay on the page', () => {
    const expand = block('expand');
    const label = block('label', {static_value: 'x'});
    const {content} = build([expand, label, block('expand', {parent_block: expand.sys_id}), block('layout', {parent_block: expand.sys_id}),
      block('divider', {parent_block: label.sys_id}), block('divider', {parent_block: 'missing'})]);
    assert.deepEqual(content.map(n => n.type), ['expand', 'paragraph', 'expand', 'layoutSection', 'rule', 'rule']);
  });
});

describe('formatting', () => {
  test('is off unless chosen', () => {
    assert.deepEqual(build([block('label', {static_value: '**a**'})]).content[0].content, [{type: 'text', text: '**a**'}]);
  });
  test('bold, italic, links and nesting', () => {
    assert.deepEqual(inline('a **b *c*** [d](https://x.example)'), [
      {type: 'text', text: 'a '},
      {type: 'text', text: 'b ', marks: [{type: 'strong'}]},
      {type: 'text', text: 'c', marks: [{type: 'strong'}, {type: 'em'}]},
      {type: 'text', text: ' '},
      {type: 'text', text: 'd', marks: [{type: 'link', attrs: {href: 'https://x.example'}}]}
    ]);
  });
  test('plain arithmetic is not italic', () => assert.deepEqual(inline('2 * 3 * 4'), [{type: 'text', text: '2 * 3 * 4'}]));
  test("a record's values cannot add formatting or links", () => {
    assert.deepEqual(inline('${title}'), [{type: 'text', text: '**not bold** [x](https://evil.example)'}]);
  });
  test('only web and mail links are kept', () => {
    assert.equal(inline('[a](${site})')[0].marks[0].attrs.href, 'https://ok.example');
    assert.equal(inline('[a](${bad})')[0].marks, undefined);
  });
  test('line breaks are kept', () => assert.deepEqual(inline('${lines}').map(n => n.text ?? n.type), ['one', 'hardBreak', 'two']));
});

describe('true/false fields', () => {
  test('false is shown and an empty field stays empty, in text and in tables', () => {
    const table = block('table', {source_table: 'incident', columns: 'number,open,none', column_labels: 'A,B,C'});
    const {content} = build([block('label', {static_value: '[${open}] [${done}] [${none}]'}), table], {record: {open: false, done: true, none: null}});
    assert.deepEqual(textNodes({content}).map(n => n.text), ['[false] [true] []', 'A', 'B', 'C', 'INC1', 'false']);
  });
  test('no script tests an element itself, because the element of a false field counts as false in ServiceNow', () => {
    // JavaScript here has no such object, so look at the source instead
    for (const name of ['ContentBuilder', 'ConfluencePublisher', 'LuxService']) {
      const source = readFileSync(new URL(`../src/fluent/script-includes/${name}.server.js`, import.meta.url), 'utf8');
      assert.doesNotMatch(source, /!element\b(?!\.)|\belement (&&|\|\||\?)|if \(element\)|getElement\([^)]*\) (&&|\|\||\?)/, name);
    }
  });
  test('an unknown field is left empty, in previews and when publishing', () => {
    const blocks = [block('label', {static_value: '[${nope}]'}), block('table', {source_table: 'incident', columns: 'number,nope'})];
    for (const readChecked of [true, false]) {
      assert.deepEqual(textNodes({content: build(blocks, {options: {readChecked}}).content}).map(n => n.text), ['[]', 'number', 'nope', 'INC1']);
    }
  });
  test('false is shown in page titles', () => {
    const env = load(tables({open: false, none: null}));
    assert.equal(env.publisher()._resolveTemplate('${number} ${open}${none}', env.record('incident', 'inc1')), 'INC1 false');
  });
});

describe('placeholders in code', () => {
  const code = (values, options) => textNodes({content: build([block('code', values)], options).content}).map(n => n.text).join('');
  test('fields are filled in, and any other ${...} stays as typed', () => {
    assert.equal(code({static_value: 'log("${number}", "${ open }"); `${user} ${a + b} ${x.y}`'}, {record: {open: false}}),
      'log("INC1", "false"); `${user} ${a + b} ${x.y}`');
  });
  test('an empty field gives nothing', () => assert.equal(code({static_value: '[${none}]'}, {record: {none: null}}), '[]'));
  test('code taken from a field is not changed', () => {
    assert.equal(code({code_source_field: 'code'}, {record: {code: 'x = "${number}"'}}), 'x = "${number}"');
  });
  test('previews hide fields the user cannot read', () => {
    const result = build([block('code', {static_value: '[${title}]'})], {options: {readChecked: true}, record: {unreadable: ['title']}});
    assert.deepEqual([textNodes({content: result.content})[0].text, result.hidden], ['[]', 1]);
  });
});

describe('read checks', () => {
  const table = block('table', {source_table: 'incident_task', columns: 'number,note', condition: 'incident=${sys_id}'});
  const texts = result => textNodes({content: result.content}).map(n => n.text);
  test('previews leave out unreadable records and fields, and count them', () => {
    const result = build([table], {options: {readChecked: true}});
    assert.deepEqual(texts(result), ['number', 'note', 'TASK1', 'visible', 'TASK3']);
    assert.equal(result.hidden, 2);
  });
  test('publishing includes them, as before', () => {
    assert.deepEqual(texts(build([table])), ['number', 'note', 'TASK1', 'visible', 'TASK2', 'hidden', 'TASK3', 'field']);
  });
  test('placeholders and code fields are checked', () => {
    const result = build([block('label', {static_value: '${number} ${title}'}), block('code', {code_source_field: 'code'})],
      {options: {readChecked: true}, record: {unreadable: ['title', 'code']}});
    assert.deepEqual(texts(result), ['INC1 ']);
    assert.equal(result.hidden, 2);
  });
  test('a condition that needs an unreadable value matches nothing', () => {
    const result = build([table], {options: {readChecked: true}, record: {unreadable: ['sys_id']}});
    assert.deepEqual(texts(result), ['number', 'note']);
  });
});
