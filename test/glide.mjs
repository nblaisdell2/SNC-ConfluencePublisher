// Minimal in-memory stand-ins for the ServiceNow server APIs the script includes use.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SRC = process.env.SCRIPT_DIR || path.join(import.meta.dirname, '../src/fluent/script-includes');

const raw = v => (v !== null && typeof v === 'object' ? v.value : (v ?? null));
const shown = v => (v !== null && typeof v === 'object' ? v.display : (v ?? null));

/**
 * Load the script includes against fake tables and a fake Confluence.
 * @param {object} tables table name -> rows; a field is a string or {value, display, secret}
 * @param {Function} respond ({method, url, body}) -> {status, body}
 */
export function load(tables = {}, respond = () => ({status: 500, body: '{}'})) {
  const requests = [];
  const messages = {error: [], info: []};
  let nextId = 1;

  class GlideRecord {
    constructor(table) {
      this.table = table;
      this.filters = [];
      this.max = Infinity;
      this.row = null;
    }
    getTableName() { return this.table; }
    isValid() { return this.table in tables; }
    addQuery(field, value) { this.filters.push(r => String(raw(r[field]) ?? '') === String(value)); }
    addNotNullQuery(field) { this.filters.push(r => Boolean(raw(r[field]))); }
    addEncodedQuery(query) {
      for (const term of query.replaceAll('^^', '\u0000').split('^').filter(Boolean)) {
        const [field, value] = term.replaceAll('\u0000', '^').split(/=(.*)/s);
        this.addQuery(field, value);
      }
    }
    orderBy() {}
    setLimit(n) { this.max = n; }
    query() {
      this.found = (tables[this.table] || []).filter(r => this.filters.every(f => f(r))).slice(0, this.max);
    }
    next() {
      this.row = this.found.shift() || null;
      return Boolean(this.row);
    }
    get(id) {
      this.row = (tables[this.table] || []).find(r => r.sys_id === id) || null;
      return Boolean(this.row);
    }
    getUniqueValue() { return this.row.sys_id; }
    getValue(field) { return raw(this.row[field]); }
    getDisplayValue(field) { return shown(this.row[field]); }
    getElement(field) {
      const v = this.row[field];
      return v === undefined ? null : {getDisplayValue: () => shown(v), getDecryptedValue: () => v.secret};
    }
    initialize() { this.row = {sys_id: `new${nextId++}`}; }
    setValue(field, value) { this.row[field] = typeof value === 'object' ? 'now' : String(value); }
    insert() { (tables[this.table] ||= []).push(this.row); return this.row.sys_id; }
    update() { return this.row.sys_id; }
  }

  class RESTMessageV2 {
    setEndpoint(url) { this.url = url; }
    setHttpMethod(method) { this.method = method; }
    setRequestHeader() {}
    setRequestBody(body) { this.body = JSON.parse(body); }
    execute() {
      requests.push(this);
      const {status, body} = respond(this);
      return {getStatusCode: () => status, getBody: () => (typeof body === 'string' ? body : JSON.stringify(body))};
    }
  }

  const context = vm.createContext({
    GlideRecord,
    GlideDateTime: class {},
    sn_ws: {RESTMessageV2},
    gs: {
      info() {}, warn() {}, error() {},
      addErrorMessage: m => messages.error.push(m),
      addInfoMessage: m => messages.info.push(m)
    },
    Class: {create: () => function (...args) { this.initialize(...args); }}
  });
  for (const name of ['ContentBuilder', 'ConfluencePublisher']) {
    vm.runInContext(fs.readFileSync(path.join(SRC, `${name}.server.js`), 'utf8'), context);
  }
  return {
    publisher: () => vm.runInContext('new ConfluencePublisher()', context),
    builder: () => vm.runInContext('new ContentBuilder()', context),
    record: (table, id) => { const gr = new GlideRecord(table); gr.get(id); return gr; },
    tables, requests, messages
  };
}

/** Every text node in an ADF document. */
export function textNodes(node) {
  return [...(node.type === 'text' ? [node] : []), ...(node.content || []).flatMap(textNodes)];
}
export const plain = value => JSON.parse(JSON.stringify(value));
