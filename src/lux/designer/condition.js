// A table or list block often shows only records linked to the page's record, such as the tasks of an
// incident. That link is stored in the condition as field=${sys_id}. These functions keep it apart
// from the rest of the condition, so the rest can be edited with the condition builder.

const LINK = /^([a-z0-9_.]+)=\$\{sys_id\}(?:\^|$)/i;
const NEW_QUERY = '^NQ';

/** @returns {{link: string, rest: string}} link is '' if the records are not linked. */
export function splitCondition(condition) {
  const parts = String(condition || '').split(NEW_QUERY);
  const link = parts[0].match(LINK)?.[1] || '';
  if (!link || !parts.every(part => part.match(LINK)?.[1] === link)) {
    return {link: '', rest: condition || ''};
  }
  return {link, rest: parts.map(part => part.replace(LINK, '')).join(NEW_QUERY)};
}

/** Each part after ^NQ is a query of its own, so each one needs the link. */
export function joinCondition(link, rest) {
  if (!link) {
    return rest || '';
  }
  return String(rest || '')
    .split(NEW_QUERY)
    .map(part => [`${link}=\${sys_id}`, part].filter(Boolean).join('^'))
    .join(NEW_QUERY);
}

export function hasPlaceholder(condition) {
  return /\$\{[^}]+\}/.test(condition || '');
}
