// A page design is a flat list of blocks in page order. A block inside a Columns or Expandable
// Section block has that block's ID in parent_block, and its column in column_index.
// These functions never change the list they are given.

export const MAX_BLOCKS = 200;

const COLUMN_COUNTS = {two_equal: 2, wide_left: 2, wide_right: 2, three_equal: 3};

const DEFAULTS = {
  type: '',
  name: '',
  source_table: '',
  condition: '',
  columns: '',
  column_labels: '',
  max_rows: '50',
  static_value: '',
  code_source_field: '',
  code_language: '',
  panel_type: 'info',
  status_color: 'neutral',
  use_formatting: false,
  heading_level: '2',
  layout_type: 'two_equal',
  parent_block: '',
  column_index: '0'
};

/** Same rule as canContain() in the ContentBuilder script include. */
export function canContain(parentType, childType) {
  if (parentType === 'layout') {
    return childType !== 'layout';
  }
  return parentType === 'expand' && childType !== 'layout' && childType !== 'expand';
}

export function isContainer(block) {
  return block.type === 'layout' || block.type === 'expand';
}

export function columnCount(block) {
  return block.type === 'layout' ? COLUMN_COUNTS[block.layout_type] || 2 : 1;
}

export function findBlock(blocks, id) {
  return blocks.find(block => block.id === id);
}

/** Blocks in one place: the page (no parent), a section, or one column. */
export function childrenOf(blocks, parentId = '', column = 0) {
  return blocks.filter(
    block =>
      block.parent_block === parentId && (!parentId || Number(block.column_index) === Number(column))
  );
}

/** Put every block after its parent, and correct places that do not exist. */
export function normalize(blocks) {
  const byId = new Map(blocks.map(block => [block.id, block]));
  const placed = blocks.map(block => {
    const parent = byId.get(block.parent_block);
    if (!parent || !canContain(parent.type, block.type)) {
      return {...DEFAULTS, ...block, parent_block: '', column_index: '0'};
    }
    const column = Math.min(Math.max(parseInt(block.column_index, 10) || 0, 0), columnCount(parent) - 1);
    return {...DEFAULTS, ...block, column_index: String(column)};
  });
  const result = [];
  const visit = (parentId, column) => {
    for (const block of childrenOf(placed, parentId, column)) {
      result.push(block);
      for (let i = 0; isContainer(block) && i < columnCount(block); i++) {
        visit(block.id, i);
      }
    }
  };
  visit('', 0);
  return result;
}

/** A block and everything inside it. */
export function subtree(blocks, id) {
  const block = findBlock(blocks, id);
  if (!block) {
    return [];
  }
  return [
    block,
    ...blocks.filter(item => item.parent_block === id).flatMap(item => subtree(blocks, item.id))
  ];
}

export function createBlock(blocks, id, type, name, values = {}) {
  return {...DEFAULTS, id, type, name: uniqueName(blocks, name), ...values};
}

export function uniqueName(blocks, name) {
  const names = new Set(blocks.map(block => block.name));
  if (!names.has(name)) {
    return name;
  }
  let number = 2;
  while (names.has(`${name} ${number}`)) {
    number++;
  }
  return `${name} ${number}`;
}

export function canPlace(blocks, id, type, parentId) {
  if (!parentId) {
    return true;
  }
  const parent = findBlock(blocks, parentId);
  return Boolean(
    parent && canContain(parent.type, type) && !subtree(blocks, id).some(item => item.id === parentId)
  );
}

/** Add blocks to a place. The first one is the root of the others. */
function place(blocks, added, {parent = '', column = 0, index = Infinity}) {
  const [root, ...rest] = added;
  const siblings = childrenOf(blocks, parent, column);
  const before = siblings[Math.max(index, 0)];
  const at = before ? blocks.indexOf(before) : blocks.length;
  const moved = {...root, parent_block: parent, column_index: String(column)};
  return normalize([...blocks.slice(0, at), moved, ...rest, ...blocks.slice(at)]);
}

export function insertBlock(blocks, block, target = {}) {
  if (!canPlace(blocks, block.id, block.type, target.parent)) {
    return blocks;
  }
  return place(blocks, [block], target);
}

/** `target.index` counts the blocks in the target place without the moved one. */
export function moveBlock(blocks, id, target) {
  const block = findBlock(blocks, id);
  if (!block || !canPlace(blocks, id, block.type, target.parent)) {
    return blocks;
  }
  const moving = subtree(blocks, id);
  const rest = blocks.filter(item => !moving.includes(item));
  return place(rest, moving, target);
}

export function removeBlock(blocks, id) {
  const removed = subtree(blocks, id);
  return blocks.filter(block => !removed.includes(block));
}

export function updateBlock(blocks, id, changes) {
  return normalize(blocks.map(block => (block.id === id ? {...block, ...changes} : block)));
}

export function positionOf(blocks, id) {
  const block = findBlock(blocks, id);
  const siblings = childrenOf(blocks, block.parent_block, block.column_index);
  return {
    parent: block.parent_block,
    column: Number(block.column_index),
    index: siblings.indexOf(block),
    count: siblings.length
  };
}

/** Copy blocks with new IDs, so that they can be added to a design. */
export function copyBlocks(blocks, makeId) {
  const ids = new Map(blocks.map(block => [block.id, makeId()]));
  return blocks.map(block => ({
    ...block,
    id: ids.get(block.id),
    parent_block: ids.get(block.parent_block) || ''
  }));
}

export function duplicateBlock(blocks, id, makeId) {
  const position = positionOf(blocks, id);
  const copies = copyBlocks(subtree(blocks, id), makeId);
  let named = blocks;
  for (const copy of copies) {
    copy.name = uniqueName(named, copy.name);
    named = [...named, copy];
  }
  return {
    blocks: place(blocks, copies, {...position, index: position.index + 1}),
    id: copies[0].id
  };
}

/** One keyboard step: past the next block, or into the next column or out of a section. */
export function stepTarget(blocks, id, direction) {
  const block = findBlock(blocks, id);
  const {parent, column, index, count} = positionOf(blocks, id);
  if (direction === 'up' && index > 0) {
    return {parent, column, index: index - 1};
  }
  if (direction === 'down' && index < count - 1) {
    return {parent, column, index: index + 1};
  }
  const container = parent ? findBlock(blocks, parent) : null;
  if (container && (direction === 'left' || direction === 'right')) {
    const next = column + (direction === 'left' ? -1 : 1);
    if (next >= 0 && next < columnCount(container)) {
      return {parent, column: next, index: Math.min(index, childrenOf(blocks, parent, next).length)};
    }
    return null;
  }
  if (container && (direction === 'up' || direction === 'down')) {
    const outside = positionOf(blocks, parent);
    return {
      parent: outside.parent,
      column: outside.column,
      index: outside.index + (direction === 'down' ? 1 : 0)
    };
  }
  if (!container && direction === 'right') {
    // Into the section or columns just above
    const above = childrenOf(blocks)[index - 1];
    if (above && canContain(above.type, block.type)) {
      return {parent: above.id, column: 0, index: childrenOf(blocks, above.id, 0).length};
    }
  }
  return null;
}

/** Where a new block goes: in the selected section or columns, or after the selected block. */
export function addTarget(blocks, selectedId, type) {
  let block = findBlock(blocks, selectedId);
  if (!block) {
    return {};
  }
  if (canContain(block.type, type)) {
    return {parent: block.id, column: 0};
  }
  while (block.parent_block && !canPlace(blocks, '', type, block.parent_block)) {
    block = findBlock(blocks, block.parent_block);
  }
  const {parent, column, index} = positionOf(blocks, block.id);
  return {parent, column, index: index + 1};
}

/** Every place a block could be moved to. */
export function placesFor(blocks, id) {
  const {type} = findBlock(blocks, id);
  const inside = blocks
    .filter(item => isContainer(item) && canPlace(blocks, id, type, item.id))
    .flatMap(item => Array.from({length: columnCount(item)}, (_, column) => ({parent: item.id, column})));
  return [{parent: '', column: 0}, ...inside];
}

/** Undo and redo for any value that is replaced rather than changed. */
export class History {
  constructor(value, limit = 100) {
    this.value = value;
    this.limit = limit;
    this.past = [];
    this.future = [];
    this.group = null;
  }

  /** Changes with the same group, such as typing in one field, are undone together. */
  push(value, group = null) {
    if (value === this.value) {
      return;
    }
    if (!group || group !== this.group) {
      this.past = [...this.past, this.value].slice(-this.limit);
    }
    this.group = group;
    this.value = value;
    this.future = [];
  }

  /** Go back to an earlier value as if the changes since then never happened. */
  cancelGroup(value) {
    if (value !== this.value) {
      this.undo();
      this.future = [];
    }
    return this.value;
  }

  undo() {
    if (this.past.length > 0) {
      this.future = [this.value, ...this.future];
      this.value = this.past.at(-1);
      this.past = this.past.slice(0, -1);
      this.group = null;
    }
    return this.value;
  }

  redo() {
    if (this.future.length > 0) {
      this.past = [...this.past, this.value];
      [this.value, ...this.future] = this.future;
      this.group = null;
    }
    return this.value;
  }
}
