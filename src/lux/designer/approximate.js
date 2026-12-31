// Draws a block without asking the server, for the canvas. ${field} names stay visible. The real page
// is built by the ContentBuilder script include.

const text = (value, marks) => (value ? [{type: 'text', text: value, ...(marks.length > 0 && {marks})}] : []);
const paragraph = content => ({type: 'paragraph', content});

function withBreaks(value, marks) {
  return value
    .split(/\r?\n/)
    .flatMap((line, index) => [...(index > 0 ? [{type: 'hardBreak'}] : []), ...text(line, marks)]);
}

function formatted(value, marks = []) {
  const pattern = /\*\*(.+?)\*\*(?!\*)|\*([^*\s](?:[^*]*[^*\s])?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  const nodes = [];
  let last = 0;
  for (const match of value.matchAll(pattern)) {
    nodes.push(...withBreaks(value.slice(last, match.index), marks));
    if (match[1]) {
      nodes.push(...formatted(match[1], [...marks, {type: 'strong'}]));
    } else if (match[2]) {
      nodes.push(...formatted(match[2], [...marks, {type: 'em'}]));
    } else {
      nodes.push(...withBreaks(match[3], [...marks, {type: 'link', attrs: {href: match[4]}}]));
    }
    last = match.index + match[0].length;
  }
  return [...nodes, ...withBreaks(value.slice(last), marks)];
}

function inline(block, value = block.static_value) {
  return block.use_formatting ? formatted(value) : text(value, []);
}

function table(block) {
  const columns = block.columns ? block.columns.split(',') : [];
  const labels = block.column_labels ? block.column_labels.split(',') : [];
  if (columns.length === 0) {
    return [];
  }
  const row = (type, values) => ({
    type: 'tableRow',
    content: values.map(value => ({type, content: [paragraph(text(value, []))]}))
  });
  return [
    {
      type: 'table',
      content: [
        row('tableHeader', columns.map((column, index) => (labels[index] || '').trim() || column)),
        row('tableCell', columns.map(column => `\${${column}}`))
      ]
    }
  ];
}

function list(type, block) {
  const items = block.static_value
    ? block.static_value.split('\n').filter(line => line.trim())
    : block.columns
      ? [`\${${block.columns.split(',')[0]}}`]
      : [];
  return items.length > 0
    ? [{type, content: items.map(item => ({type: 'listItem', content: [paragraph(inline(block, item.trim()))]}))}]
    : [];
}

/** Nodes for a block, without the blocks inside it. Empty if there is nothing to show yet. */
export function approximate(block) {
  switch (block.type) {
    case 'heading':
      return block.static_value
        ? [{type: 'heading', attrs: {level: Number(block.heading_level) || 2}, content: inline(block)}]
        : [];
    case 'label':
      return block.static_value ? [paragraph(inline(block))] : [];
    case 'panel':
      return [{type: 'panel', attrs: {panelType: block.panel_type}, content: [paragraph(inline(block))]}];
    case 'status':
      return [
        paragraph([{type: 'status', attrs: {text: block.static_value || 'Status', color: block.status_color}}])
      ];
    case 'link': {
      const [label, address] = block.static_value.split('|');
      const href = (address ?? label).trim();
      return href ? [paragraph(text(label.trim() || href, [{type: 'underline'}]))] : [];
    }
    case 'code': {
      const code = block.code_source_field ? `\${${block.code_source_field}}` : block.static_value;
      return code ? [{type: 'codeBlock', content: text(code, [])}] : [];
    }
    case 'divider':
      return [{type: 'rule'}];
    case 'table':
      return table(block);
    case 'bullet_list':
      return list('bulletList', block);
    case 'numbered_list':
      return list('orderedList', block);
    default:
      return [];
  }
}
