// Tests of the Page Designer's block functions and other plain interface code.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import * as tree from '../src/lux/designer/block-tree.js';
import {isPageId, parsePageId} from '../src/lux/utils/page-id.js';

const page = (...rows) =>
  tree.normalize(
    rows.map(([id, type, parent = '', column = 0]) => ({id, type, name: id, parent_block: parent, column_index: String(column)}))
  );
// 'a, L[b | c]' shows a page with block a and a two-column block L
const show = (blocks, parent = '', column = 0) =>
  tree
    .childrenOf(blocks, parent, column)
    .map(block => {
      if (!tree.isContainer(block)) return block.id;
      const columns = Array.from({length: tree.columnCount(block)}, (_, i) => show(blocks, block.id, i));
      return `${block.id}[${columns.join(' | ')}]`;
    })
    .join(', ');
const sample = () =>
  page(['a', 'label'], ['L', 'layout'], ['b', 'label', 'L', 0], ['c', 'label', 'L', 1], ['E', 'expand'], ['d', 'label', 'E']);

test('normalize puts blocks after their parent and corrects bad places', () => {
  const blocks = page(['x', 'label', 'L', 7], ['L', 'layout'], ['y', 'layout', 'L'], ['z', 'label', 'gone']);
  assert.equal(show(blocks), 'L[ | x], y[ | ], z');
  assert.deepEqual(blocks.map(b => b.id), ['L', 'x', 'y', 'z']);
});

test('insert adds at a place, at the end by default, and refuses places Confluence does not allow', () => {
  const add = (type, target) => show(tree.insertBlock(sample(), tree.createBlock([], 'n', type, 'n'), target));
  assert.equal(add('label'), 'a, L[b | c], E[d], n');
  assert.equal(add('label', {index: 1}), 'a, n, L[b | c], E[d]');
  assert.equal(add('label', {parent: 'L', column: 1, index: 0}), 'a, L[b | n, c], E[d]');
  assert.equal(add('expand', {parent: 'L', column: 0}), 'a, L[b, n[] | c], E[d]');
  assert.equal(add('layout', {parent: 'L'}), 'a, L[b | c], E[d]');
  assert.equal(add('expand', {parent: 'E'}), 'a, L[b | c], E[d]');
});

test('move takes nested blocks along and counts places without the moved block', () => {
  const move = (id, target) => show(tree.moveBlock(sample(), id, target));
  assert.equal(move('a', {index: 1}), 'L[b | c], a, E[d]');
  assert.equal(move('L', {index: 0}), 'L[b | c], a, E[d]');
  assert.equal(move('E', {parent: 'L', column: 1}), 'a, L[b | c, E[d]]');
  assert.equal(move('b', {parent: 'L', column: 1, index: 1}), 'a, L[ | c, b], E[d]');
  assert.equal(move('d', {index: 0}), 'd, a, L[b | c], E[]');
  // Not into itself, or into its own content
  assert.equal(move('E', {parent: 'E'}), show(sample()));
  const nested = page(['L', 'layout'], ['E', 'expand', 'L'], ['d', 'label', 'E']);
  assert.equal(show(tree.moveBlock(nested, 'L', {parent: 'E'})), show(nested));
});

test('remove deletes nested blocks too, and the given list is never changed', () => {
  const before = sample();
  const copy = structuredClone(before);
  assert.equal(show(tree.removeBlock(before, 'L')), 'a, E[d]');
  tree.moveBlock(before, 'a', {index: 2});
  tree.updateBlock(before, 'a', {name: 'changed'});
  tree.duplicateBlock(before, 'L', () => Math.random());
  assert.deepEqual(before, copy);
});

test('fewer columns move the blocks of the missing column to the last one', () => {
  let blocks = page(['L', 'layout'], ['b', 'label', 'L', 0]);
  blocks = tree.updateBlock(blocks, 'L', {layout_type: 'three_equal'});
  blocks = tree.moveBlock(blocks, 'b', {parent: 'L', column: 2});
  assert.equal(show(blocks), 'L[ |  | b]');
  assert.equal(show(tree.updateBlock(blocks, 'L', {layout_type: 'wide_left'})), 'L[ | b]');
});

test('duplicate copies nested blocks with new IDs and names', () => {
  let number = 0;
  const {blocks, id} = tree.duplicateBlock(sample(), 'L', () => `n${++number}`);
  assert.equal(show(blocks), 'a, L[b | c], n1[n2 | n3], E[d]');
  assert.equal(id, 'n1');
  assert.deepEqual(blocks.filter(b => b.id.startsWith('n')).map(b => b.name), ['L 2', 'b 2', 'c 2']);
});

test('keyboard steps move within a place, between columns, and in and out of containers', () => {
  const step = (id, direction) => {
    const target = tree.stepTarget(sample(), id, direction);
    return target && show(tree.moveBlock(sample(), id, target));
  };
  assert.equal(step('a', 'up'), null);
  assert.equal(step('a', 'down'), 'L[b | c], a, E[d]');
  assert.equal(step('E', 'up'), 'a, E[d], L[b | c]');
  assert.equal(step('b', 'right'), 'a, L[ | b, c], E[d]');
  assert.equal(step('b', 'left'), null);
  assert.equal(step('b', 'up'), 'a, b, L[ | c], E[d]');
  assert.equal(step('b', 'down'), 'a, L[ | c], b, E[d]');
  assert.equal(step('E', 'right'), 'a, L[b, E[d] | c]');
  assert.equal(step('L', 'right'), null);
});

test('names stay unique', () => {
  assert.equal(tree.uniqueName([{name: 'Text'}, {name: 'Text 2'}], 'Text'), 'Text 3');
  assert.equal(tree.uniqueName([], 'Text'), 'Text');
});

test('history undoes grouped changes together', () => {
  const history = new tree.History('a');
  history.push('b', 'typing');
  history.push('c', 'typing');
  history.push('d');
  assert.equal(history.undo(), 'c');
  assert.equal(history.undo(), 'a');
  assert.equal(history.undo(), 'a');
  assert.equal(history.redo(), 'c');
  history.push('e');
  assert.equal(history.redo(), 'e');
  assert.equal(history.undo(), 'c');
});

test('the nesting rule and the column counts match the server', () => {
  const source = readFileSync(new URL('../src/fluent/script-includes/ContentBuilder.server.js', import.meta.url), 'utf8');
  const builder = new Function('Class', `${source}; return ContentBuilder.prototype;`)({create: () => function () {}});
  const types = ['label', 'heading', 'table', 'expand', 'layout'];
  for (const parent of types) {
    for (const child of types) {
      assert.equal(tree.canContain(parent, child), builder.canContain(parent, child), `${child} in ${parent}`);
    }
  }
  for (const [layout, widths] of Object.entries(builder.LAYOUTS)) {
    assert.equal(tree.columnCount({type: 'layout', layout_type: layout}), widths.length, layout);
  }
});

test('page IDs are read from Confluence links', () => {
  assert.equal(parsePageId(' 12345 '), '12345');
  assert.equal(parsePageId('https://x.atlassian.net/wiki/spaces/CT/pages/98765/My+Page'), '98765');
  assert.equal(parsePageId('https://x.atlassian.net/wiki/spaces/CT/pages/edit-v2/42'), '42');
  assert.equal(parsePageId('https://x.atlassian.net/wiki/pages/viewpage.action?pageId=77'), '77');
  assert.equal(parsePageId('my page'), 'my page');
  assert.equal(isPageId('12'), true);
  assert.equal(isPageId(''), true);
  assert.equal(isPageId('my page'), false);
});
