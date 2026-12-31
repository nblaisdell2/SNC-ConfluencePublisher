// Minimal in-memory stand-ins for the ServiceNow server APIs the script includes use.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SRC = process.env.SCRIPT_DIR || path.join(import.meta.dirname, '../src/fluent/script-includes');

const raw = v => typeof v === 'boolean' ? String(Number(v)) : (v !== null && typeof v === 'object' ? v.value : (v ?? null));
const shown = v => typeof v === 'boolean' ? String(v) : (v !== null && typeof v === 'object' ? v.display : (v ?? null));

/**
 * Load the script includes against fake tables and a fake Confluence.
 * @param {object} tables table name -> rows; a field is a string or {value, display, secret}
 * @param {Function} respond ({method, url, body}) -> {status, body, headers}
 */
export function load(tables = {}, respond = () => ({status: 500, body: '{}'}), {roles = ['x_2356682_conflu_0.user', 'x_2356682_conflu_0.admin']} = {}) {
  const requests = [];
  const messages = {error: [], info: []};
  const events = [];
  const clock = {now: Date.UTC(2026, 0, 1)};
  const timestamp = () => new Date(clock.now).toISOString().slice(0, 19).replace('T', ' ');
  let nextId = 1;

  class GlideRecord {
    constructor(table) {
      this.table = table;
      this.filters = [];
      this.max = Infinity;
      this.sorts = [];
      this.row = null;
    }
    getTableName() { return this.table; }
    getClassDisplayValue() { return this.table[0].toUpperCase() + this.table.slice(1).replaceAll('_', ' '); }
    isValid() { return this.table in tables; }
    addQuery(field, operator, value) {
      if (value === undefined) [operator, value] = ['=', operator];
      const test = {'=': (a, b) => a === b, '>=': (a, b) => a >= b, '<': (a, b) => a < b}[operator];
      this.filters.push(r => test(String(raw(r[field]) ?? ''), String(value)));
    }
    addNotNullQuery(field) { this.filters.push(r => Boolean(raw(r[field]))); }
    addEncodedQuery(query) {
      for (const term of query.replaceAll('^^', '\u0000').split('^').filter(Boolean)) {
        const [field, value] = term.replaceAll('\u0000', '^').split(/=(.*)/s);
        this.addQuery(field, value);
      }
    }
    // Terms are field=value; anything else counts as invalid.
    isEncodedQueryValid(query) { return query.replaceAll('^^', '').split('^').filter(Boolean).every(t => /^[\w.]+=/.test(t)); }
    // Like the database, empty values sort first
    orderBy(field) { this.sorts.push(field); }
    orderByDesc(field) { this.sorts.push('-' + field); }
    chooseWindow(from, to) { this.from = from; this.max = to; }
    setLimit(n) { this.max = n; }
    query() {
      this.found = (tables[this.table] || []).filter(r => this.filters.every(f => f(r)))
        .sort((a, b) => this.sorts.reduce((n, s) => {
          const field = s.replace('-', '');
          return n || (s === field ? 1 : -1) * String(raw(a[field]) ?? '').localeCompare(String(raw(b[field]) ?? ''), 'en', {numeric: true});
        }, 0))
        .slice(this.from || 0, this.max);
    }
    next() {
      this.row = this.found.shift() || null;
      return Boolean(this.row);
    }
    get(id) {
      this.row = (tables[this.table] || []).find(r => r.sys_id === id) || null;
      return Boolean(this.row);
    }
    canRead() { return !this.row.secret; }
    getUniqueValue() { return this.row.sys_id; }
    getValue(field) { return raw(this.row[field]); }
    getDisplayValue(field = 'number') { return shown(this.row[field]); }
    canDelete() { return true; }
    deleteRecord() { tables[this.table].splice(tables[this.table].indexOf(this.row), 1); return true; }
    deleteMultiple() { this.found.forEach(r => tables[this.table].splice(tables[this.table].indexOf(r), 1)); }
    updateMultiple() { this.found.forEach(r => Object.assign(r, this.changes)); }
    getElement(field) {
      const v = this.row[field];
      // An unknown field gives an object that only looks like null
      return v === undefined ? {toString: () => 'null'} : {canRead: () => !(this.row.unreadable || []).includes(field), getDisplayValue: () => shown(v), getDecryptedValue: () => v.secret};
    }
    initialize() { this.row = {sys_id: `new${nextId++}`}; }
    setValue(field, value) {
      const text = value !== null && typeof value === 'object' ? value.getValue() : String(value);
      if (!this.row) return void ((this.changes ||= {})[field] = text);
      if (String(raw(this.row[field]) ?? '') !== text) this.changed = true;
      this.row[field] = text;
    }
    insert() { this.row.sys_updated_on = this.row.sys_created_on = timestamp(); (tables[this.table] ||= []).push(this.row); return this.row.sys_id; }
    update() {
      if (this.changed) this.row.sys_mod_count = String(Number(this.row.sys_mod_count || 0) + 1);
      this.changed = false;
      this.row.sys_updated_on = timestamp();
      return this.row.sys_id;
    }
  }

  // Leaves out what the user cannot read, as access rules do
  class GlideRecordSecure extends GlideRecord {
    query() { super.query(); this.found = this.found.filter(r => !r.secret); }
  }

  class GlideAggregate extends GlideRecord {
    addAggregate() {}
    groupBy(field) { this.group = field; }
    query() {
      super.query();
      const counts = new Map(this.group ? [] : [['', 0]]);
      for (const r of this.found) {
        const key = this.group ? raw(r[this.group]) : '';
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      this.found = [...counts].map(([key, count]) => ({[this.group]: key, count}));
    }
    getAggregate() { return String(this.row.count); }
  }

  class RESTMessageV2 {
    setEndpoint(url) { this.url = url; }
    setHttpMethod(method) { this.method = method; }
    setRequestHeader() {}
    // ServiceNow takes ${...} for a variable of the message, and blanks it
    setRequestBody(body) { this.body = JSON.parse(body.replace(/\$\{[^}]*\}/g, '')); }
    execute() {
      requests.push(this);
      const {status, body, headers = {}} = respond(this);
      return {getStatusCode: () => status, getBody: () => (typeof body === 'string' ? body : JSON.stringify(body)), getHeader: name => headers[name] ?? null};
    }
  }

  const context = vm.createContext({
    GlideRecord, GlideRecordSecure, GlideAggregate,
    GlideDateTime: class {
      constructor(value) { this.ms = value ? Date.parse(value.replace(' ', 'T') + 'Z') : clock.now; }
      setDisplayValueInternal(value) { this.ms = Date.parse(value.replace(' ', 'T') + 'Z'); }
      addDaysLocalTime(n) { this.ms += n * 86400000; }
      getLocalDate() { return {getValue: () => this.getValue().slice(0, 10)}; }
      addSeconds(n) { this.ms += n * 1000; }
      getValue() { return new Date(this.ms).toISOString().slice(0, 19).replace('T', ' '); }
    },
    sn_ws: {RESTMessageV2},
    gs: {
      hasRole: role => roles.includes(role),
      eventQueue: (name, record, parm1) => events.push(parm1),
      info() {}, warn() {}, error() {},
      addErrorMessage: m => messages.error.push(m),
      addInfoMessage: m => messages.info.push(m)
    },
    Class: {create: () => function (...args) { this.initialize(...args); }}
  });
  for (const name of ['ContentBuilder', 'ConfluencePublisher', 'LuxService']) {
    vm.runInContext(fs.readFileSync(path.join(SRC, `${name}.server.js`), 'utf8'), context);
  }
  return {
    /** Handle queued events until there are none, as the event queue does. */
    runQueue() {
      while (events.length) vm.runInContext('new ConfluencePublisher()', context).processQueue(events.shift());
    },
    /** Move time forward, then run the scheduled job. */
    later(minutes) {
      clock.now += minutes * 60000;
      vm.runInContext('new ConfluencePublisher()', context).resumeQueue();
      this.runQueue();
    },
    /** Call the REST API: api('getRuns', {id, query, body}) -> {status, ...result}. */
    api(method, {id, query = {}, body} = {}) {
      let status = 200;
      // ServiceNow fails when this happens, and the script cannot catch it
      let missingBodyRead = false;
      const request = {pathParams: {id}, queryParams: Object.fromEntries(Object.entries(query).map(([k, v]) => [k, [v]])), get body() { missingBodyRead ||= body === undefined; return {data: body}; }};
      const result = vm.runInContext('new LuxService()', context).handle(method, request, {setStatus: s => { status = s; }});
      if (missingBodyRead) throw new Error(`${method} read the body of a request without one`);
      return {status, ...plain(result)};
    },
    events,
    publisher: () => vm.runInContext('new ConfluencePublisher()', context),
    builder: options => new (vm.runInContext('ContentBuilder', context))(options),
    record: (table, id) => { const gr = new GlideRecord(table); gr.get(id); return gr; },
    tables, requests, messages
  };
}

/** Every text node in an ADF document. */
export function textNodes(node) {
  return [...(node.type === 'text' ? [node] : []), ...(node.content || []).flatMap(textNodes)];
}
export const plain = value => JSON.parse(JSON.stringify(value));
