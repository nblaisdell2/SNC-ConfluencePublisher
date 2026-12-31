var LuxService = Class.create()
LuxService.prototype = {
    USER_ROLE: 'x_2356682_conflu_0.user',
    ADMIN_ROLE: 'x_2356682_conflu_0.admin',
    DEFINITION: 'x_2356682_conflu_0_publishing_definition',
    BLOCK: 'x_2356682_conflu_0_content_block',
    CONNECTION: 'x_2356682_conflu_0_connection_config',
    RUN: 'x_2356682_conflu_0_publish_run',
    LINK: 'x_2356682_conflu_0_page_link',

    DEFINITION_FIELDS: ['name', 'connection_config', 'source_table', 'condition', 'target_space_key', 'parent_page_id', 'template_page_id',
        'title_template', 'version_message_template', 'mode', 'match_strategy', 'max_records', 'take_over_pages', 'active'],
    CONNECTION_FIELDS: ['name', 'site_url', 'cloud_id', 'oauth_entity', 'default_space_key'],
    RUN_FIELDS: ['publishing_definition', 'definition_name', 'source_table', 'source_id', 'status', 'operation', 'http_status', 'page_id',
        'page_url', 'version', 'error_message', 'retry_count', 'next_attempt', 'custom_content', 'sys_created_on', 'sys_created_by', 'sys_updated_on'],

    BLOCK_CHOICES: {
        type: ['label', 'heading', 'bullet_list', 'numbered_list', 'table', 'panel', 'status', 'link', 'code', 'divider', 'expand', 'layout'],
        panel_type: ['info', 'note', 'success', 'warning', 'error'],
        status_color: ['neutral', 'blue', 'green', 'yellow', 'red', 'purple'],
        layout_type: ['two_equal', 'wide_left', 'wide_right', 'three_equal']
    },
    BLOCK_LENGTHS: { name: 100, static_value: 4000, condition: 4000, columns: 4000, column_labels: 500, source_table: 80, code_source_field: 80, code_language: 40 },
    MAX_BLOCKS: 200,
    MAX_OVERVIEW_RUNS: 10000,

    // ServiceNow fails, in a way that cannot be caught, if a script reads the body of a request without one
    BODY_METHODS: ['saveDefinition', 'duplicateDefinition', 'testPublish', 'saveBlocks', 'getPreview', 'retryRuns', 'saveConnection'],

    initialize: function () {},

    /**
     * Run one of the methods below for a REST request, and turn problems into HTTP errors.
     */
    handle: function (method, request, response) {
        try {
            this._require(this.USER_ROLE)
            var query = {}
            for (var key in request.queryParams) {
                query[key] = String([].concat(request.queryParams[key])[0])
            }
            var body = this.BODY_METHODS.indexOf(method) > -1 && request.body.data
            return this[method]({ id: request.pathParams && request.pathParams.id ? String(request.pathParams.id) : '', query: query, body: body || {} })
        } catch (e) {
            response.setStatus((e && e.status) || 400)
            return { error: (e && e.message) || String(e) }
        }
    },

    _fail: function (status, message) {
        var error = new Error(message)
        error.status = status
        throw error
    },

    _require: function (role) {
        if (!gs.hasRole(role)) {
            this._fail(403, 'You do not have permission to do this.')
        }
    },

    /**
     * Load a record the user can read.
     */
    _load: function (table, id, label) {
        var gr = new GlideRecordSecure(table)
        if (!id || !gr.get(id) || !gr.canRead()) {
            this._fail(404, label + ' not found.')
        }
        return gr
    },

    _values: function (gr, fields) {
        var values = { id: gr.getUniqueValue() }
        for (var i = 0; i < fields.length; i++) {
            values[fields[i]] = gr.getValue(fields[i]) || ''
        }
        return values
    },

    _isTrue: function (value) {
        return String(value) === '1' || String(value) === 'true'
    },

    _count: function (table, query) {
        var ga = new GlideAggregate(table)
        ga.addAggregate('COUNT')
        for (var field in query) {
            ga.addQuery(field, query[field])
        }
        ga.query()
        return ga.next() ? parseInt(ga.getAggregate('COUNT'), 10) : 0
    },

    // ----- Overview -----

    getOverview: function (input) {
        var days = Math.min(Math.max(parseInt(input.query.days, 10) || 30, 1), 90)
        // Today counts as the first day
        var from = new GlideDateTime()
        from.addSeconds(-(days - 1) * 86400)
        var firstDay = this._localDay(from)

        var status = { success: 0, error: 0, skipped: 0, queued: 0, in_progress: 0 }
        var byDay = {}
        var byDefinition = {}
        var total = 0
        var gr = new GlideRecordSecure(this.RUN)
        gr.addQuery('sys_created_on', '>=', this._dayStart(firstDay))
        gr.orderByDesc('sys_created_on')
        gr.setLimit(this.MAX_OVERVIEW_RUNS)
        gr.query()
        while (gr.next()) {
            var runStatus = gr.getValue('status')
            var day = this._localDay(new GlideDateTime(gr.getValue('sys_created_on')))
            byDay[day] = byDay[day] || { success: 0, error: 0, skipped: 0, waiting: 0 }
            byDay[day][runStatus === 'queued' || runStatus === 'in_progress' ? 'waiting' : runStatus]++
            status[runStatus]++
            total++
            var definitionId = gr.getValue('publishing_definition')
            if (definitionId) {
                byDefinition[definitionId] = (byDefinition[definitionId] || 0) + 1
            }
        }

        var trend = []
        for (var i = 0; i < days; i++) {
            var date = new GlideDateTime()
            date.addSeconds(-(days - 1 - i) * 86400)
            var name = this._localDay(date)
            var counts = byDay[name] || { success: 0, error: 0, skipped: 0, waiting: 0 }
            trend.push({ day: name, success: counts.success, error: counts.error, skipped: counts.skipped, waiting: counts.waiting })
        }

        var definitions = this.getDefinitions().definitions
        var used = []
        var attention = []
        for (var d = 0; d < definitions.length; d++) {
            var definition = definitions[d]
            if (byDefinition[definition.id]) {
                used.push({ id: definition.id, name: definition.name, runs: byDefinition[definition.id] })
            }
            for (var p = 0; p < definition.problems.length; p++) {
                attention.push({ id: definition.id, name: definition.name, problem: definition.problems[p] })
            }
        }
        used.sort(function (a, b) { return b.runs - a.runs })

        return {
            days: days,
            definitions: definitions.length,
            active_definitions: definitions.filter(function (item) { return item.active }).length,
            pages: this._count(this.LINK, {}),
            runs: total,
            truncated: total === this.MAX_OVERVIEW_RUNS,
            by_status: status,
            waiting: this._count(this.RUN, { status: 'queued' }) + this._count(this.RUN, { status: 'in_progress' }),
            trend: trend,
            most_used: used.slice(0, 5),
            attention: attention,
            failures: this.getRuns({ query: { status: 'error', limit: '5' } }).runs
        }
    },

    _localDay: function (dateTime) {
        return String(dateTime.getLocalDate().getValue())
    },

    /**
     * Start of a day in the user's time zone, as stored in the database.
     */
    _dayStart: function (day, nextDay) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
            this._fail(400, 'Dates must look like 2026-12-31.')
        }
        var time = new GlideDateTime()
        time.setDisplayValueInternal(day + ' 00:00:00')
        if (nextDay) {
            time.addDaysLocalTime(1)
        }
        return time.getValue()
    },

    // ----- Definitions -----

    getDefinitions: function () {
        var blocks = this._countBy(this.BLOCK, 'publishing_definition')
        var pages = this._countBy(this.LINK, 'publishing_definition')
        var connections = {}
        var connectionGr = new GlideRecordSecure(this.CONNECTION)
        connectionGr.query()
        while (connectionGr.next()) {
            connections[connectionGr.getUniqueValue()] = Boolean(connectionGr.getValue('cloud_id') && connectionGr.getValue('oauth_entity'))
        }

        var definitions = []
        var gr = new GlideRecordSecure(this.DEFINITION)
        gr.orderBy('name')
        gr.query()
        while (gr.next()) {
            var id = gr.getUniqueValue()
            var problems = []
            if (!this._isTrue(gr.getValue('active'))) {
                problems.push('inactive')
            }
            if (!gr.getValue('template_page_id') && !blocks[id]) {
                problems.push('no_blocks')
            }
            if (!connections[gr.getValue('connection_config')]) {
                problems.push('no_connection')
            }
            if (!gr.getValue('condition')) {
                problems.push('no_condition')
            }
            definitions.push({
                id: id,
                name: gr.getValue('name') || '',
                source_table: gr.getValue('source_table') || '',
                source_table_label: this._tableLabel(gr.getValue('source_table')),
                space: gr.getValue('target_space_key') || '',
                template: Boolean(gr.getValue('template_page_id')),
                active: this._isTrue(gr.getValue('active')),
                blocks: blocks[id] || 0,
                pages: pages[id] || 0,
                updated: gr.getValue('sys_updated_on') || '',
                problems: problems
            })
        }
        return { definitions: definitions }
    },

    /** The label of a table, or its name if the table does not exist. */
    _tableLabel: function (table) {
        var gr = new GlideRecord(table || '')
        return (table && gr.isValid() && gr.getClassDisplayValue()) || table || ''
    },

    _countBy: function (table, field) {
        var counts = {}
        var ga = new GlideAggregate(table)
        ga.addAggregate('COUNT')
        ga.groupBy(field)
        ga.query()
        while (ga.next()) {
            counts[ga.getValue(field)] = parseInt(ga.getAggregate('COUNT'), 10)
        }
        return counts
    },

    getDefinition: function (input) {
        var gr = this._load(this.DEFINITION, input.id, 'Definition')
        var values = this._values(gr, this.DEFINITION_FIELDS)
        values.active = this._isTrue(values.active)
        values.take_over_pages = this._isTrue(values.take_over_pages)
        values.version = gr.getValue('sys_mod_count') || '0'
        values.connection_name = gr.getDisplayValue('connection_config') || ''
        values.source_table_label = this._tableLabel(gr.getValue('source_table'))
        values.blocks = this._count(this.BLOCK, { publishing_definition: values.id })
        values.pages = this._count(this.LINK, { publishing_definition: values.id })
        values.runs = this._count(this.RUN, { publishing_definition: values.id })
        values.waiting = this._count(this.RUN, { publishing_definition: values.id, status: 'queued' })
        values.can_edit = gs.hasRole(this.ADMIN_ROLE)
        return values
    },

    saveDefinition: function (input) {
        this._require(this.ADMIN_ROLE)
        var body = input.body
        this._checkDefinition(body)

        var gr
        if (input.id) {
            gr = this._load(this.DEFINITION, input.id, 'Definition')
            if (String(body.version) !== (gr.getValue('sys_mod_count') || '0')) {
                this._fail(409, 'Someone else changed this definition. Reload it to see the latest version.')
            }
        } else {
            gr = new GlideRecordSecure(this.DEFINITION)
            gr.initialize()
        }
        for (var i = 0; i < this.DEFINITION_FIELDS.length; i++) {
            var field = this.DEFINITION_FIELDS[i]
            var value = body[field]
            gr.setValue(field, typeof value === 'boolean' ? (value ? '1' : '0') : value === undefined || value === null ? '' : String(value).trim())
        }
        var id = input.id ? gr.update() : gr.insert()
        if (!id) {
            this._fail(500, 'ServiceNow did not save the definition.')
        }
        return this.getDefinition({ id: String(id) })
    },

    _checkDefinition: function (body) {
        var required = { name: 'Name', connection_config: 'Connection', source_table: 'Table', condition: 'Condition', target_space_key: 'Space', title_template: 'Page title' }
        for (var field in required) {
            if (!body[field] || !String(body[field]).trim()) {
                this._fail(400, required[field] + ' is required.')
            }
        }
        this._checkLengths(body, { name: 100, condition: 4000, target_space_key: 40, title_template: 200, version_message_template: 200 })
        this._load(this.CONNECTION, String(body.connection_config), 'Connection')
        this._checkQuery(String(body.source_table), String(body.condition), 'The condition')
        this._checkChoice(body.mode, ['create', 'update', 'upsert'], 'Mode')
        this._checkChoice(body.match_strategy, ['by_stored_page_id', 'by_title_in_space'], 'Match strategy')
        if (!/^[1-9]\d{0,4}$/.test(String(body.max_records))) {
            this._fail(400, 'Max Records must be a whole number from 1 to 99999.')
        }
        if (!/^\d*$/.test(String(body.parent_page_id || '')) || !/^\d*$/.test(String(body.template_page_id || ''))) {
            this._fail(400, 'Confluence page IDs contain only digits.')
        }
    },

    _checkLengths: function (values, lengths) {
        for (var field in lengths) {
            if (values[field] && String(values[field]).length > lengths[field]) {
                this._fail(400, 'The value of ' + field + ' is longer than ' + lengths[field] + ' characters.')
            }
        }
    },

    _checkChoice: function (value, choices, label) {
        if (choices.indexOf(String(value)) === -1) {
            this._fail(400, label + ' has an unknown value.')
        }
    },

    /**
     * ServiceNow ignores the invalid parts of a query, which would match more records.
     */
    _checkQuery: function (table, query, label) {
        var gr = new GlideRecord(table)
        if (!gr.isValid()) {
            this._fail(400, 'Table "' + table + '" does not exist.')
        }
        if (query && !gr.isEncodedQueryValid(query.replace(/\^?EQ$/, ''))) {
            this._fail(400, label + ' is not valid for table "' + table + '".')
        }
    },

    duplicateDefinition: function (input) {
        this._require(this.ADMIN_ROLE)
        var source = this._load(this.DEFINITION, input.id, 'Definition')
        var gr = new GlideRecordSecure(this.DEFINITION)
        gr.initialize()
        for (var i = 0; i < this.DEFINITION_FIELDS.length; i++) {
            gr.setValue(this.DEFINITION_FIELDS[i], source.getValue(this.DEFINITION_FIELDS[i]) || '')
        }
        gr.setValue('name', (String(input.body.name || '').trim() || 'Copy of ' + source.getValue('name')).substring(0, 100))
        // A copy with the same condition would publish every page twice
        gr.setValue('active', '0')
        var id = gr.insert()
        if (!id) {
            this._fail(500, 'ServiceNow did not save the copy.')
        }
        var blocks = this.getBlocks({ id: input.id }).blocks
        for (var b = 0; b < blocks.length; b++) {
            blocks[b].id = 'new-' + blocks[b].id
            blocks[b].parent_block = blocks[b].parent_block ? 'new-' + blocks[b].parent_block : ''
        }
        this._writeBlocks(String(id), blocks)
        return this.getDefinition({ id: String(id) })
    },

    /**
     * Delete a definition with its blocks, page links and queued runs. Finished runs keep its name.
     * Confluence pages are not touched.
     */
    deleteDefinition: function (input) {
        this._require(this.ADMIN_ROLE)
        var gr = this._load(this.DEFINITION, input.id, 'Definition')
        if (!gr.canDelete()) {
            this._fail(403, 'You do not have permission to delete this definition.')
        }
        if (this._count(this.RUN, { publishing_definition: input.id, status: 'in_progress' }) > 0) {
            this._fail(409, 'This definition is publishing right now. Try again when it has finished.')
        }
        var name = gr.getValue('name') || ''

        // Users cannot change runs and links directly, so these are not GlideRecordSecure. Access is checked above.
        this._related(this.RUN, input.id, 'queued').deleteMultiple()
        var runs = this._related(this.RUN, input.id)
        runs.setValue('definition_name', name)
        runs.setValue('publishing_definition', '')
        runs.updateMultiple()
        this._related(this.LINK, input.id).deleteMultiple()
        this._related(this.BLOCK, input.id).deleteMultiple()
        if (!gr.deleteRecord()) {
            this._fail(500, 'ServiceNow did not delete the definition.')
        }
        return { deleted: true }
    },

    _related: function (table, definitionId, status) {
        var gr = new GlideRecord(table)
        gr.addQuery('publishing_definition', definitionId)
        if (status) {
            gr.addQuery('status', status)
        }
        gr.query()
        return gr
    },

    /**
     * How many records would be published, or why publishing would be refused.
     */
    getMatchCount: function (input) {
        this._load(this.DEFINITION, input.id, 'Definition')
        try {
            return { count: new ConfluencePublisher().countRecords(input.id), problem: '' }
        } catch (e) {
            return { count: 0, problem: e.message }
        }
    },

    publishDefinition: function (input) {
        this._load(this.DEFINITION, input.id, 'Definition')
        var started = new GlideDateTime().getValue()
        var result = new ConfluencePublisher().startPublish(input.id)
        if (result.error) {
            this._fail(400, result.error)
        }
        return { count: result.count, started: started }
    },

    testPublish: function (input) {
        this._require(this.ADMIN_ROLE)
        this._load(this.DEFINITION, input.id, 'Definition')
        return new ConfluencePublisher().testPublish(input.id, String(input.body.record || ''))
    },

    // ----- Blocks -----

    getBlocks: function (input) {
        this._load(this.DEFINITION, input.id, 'Definition')
        var fields = new ContentBuilder().BLOCK_FIELDS
        var blocks = []
        var version = []
        var gr = new GlideRecordSecure(this.BLOCK)
        gr.addQuery('publishing_definition', input.id)
        gr.orderBy('order')
        gr.orderBy('sys_created_on')
        gr.query()
        while (gr.next()) {
            var block = this._values(gr, fields)
            block.use_formatting = this._isTrue(block.use_formatting)
            blocks.push(block)
            version.push(block.id + ':' + gr.getValue('sys_mod_count'))
        }
        return { blocks: blocks, version: this._hash(version.sort().join()) }
    },

    /**
     * A short fingerprint, only used to notice that something changed.
     */
    _hash: function (text) {
        var a = 5381
        var b = 52711
        for (var i = 0; i < text.length; i++) {
            a = (a * 33 + text.charCodeAt(i)) % 4294967296
            b = (b * 31 + text.charCodeAt(i)) % 4294967296
        }
        return a.toString(36) + b.toString(36)
    },

    saveBlocks: function (input) {
        this._require(this.ADMIN_ROLE)
        var definition = this._load(this.DEFINITION, input.id, 'Definition')
        var blocks = input.body.blocks
        this._checkBlocks(blocks, Boolean(definition.getValue('template_page_id')))
        if (input.body.version !== this.getBlocks({ id: input.id }).version) {
            this._fail(409, 'Someone else changed this page design. Reload it to see the latest version.')
        }
        this._writeBlocks(input.id, blocks)
        return this.getBlocks({ id: input.id })
    },

    _checkBlocks: function (blocks, usesTemplate) {
        if (!blocks || typeof blocks.length !== 'number') {
            this._fail(400, 'The page design is missing.')
        }
        if (blocks.length > this.MAX_BLOCKS) {
            this._fail(400, 'A page can have at most ' + this.MAX_BLOCKS + ' blocks.')
        }
        var builder = new ContentBuilder()
        var byId = {}
        var names = {}
        var i
        for (i = 0; i < blocks.length; i++) {
            if (!blocks[i].id || byId[blocks[i].id]) {
                this._fail(400, 'Every block needs its own ID.')
            }
            byId[blocks[i].id] = blocks[i]
        }
        for (i = 0; i < blocks.length; i++) {
            var block = blocks[i]
            var label = 'Block "' + (block.name || i + 1) + '": '
            if (!String(block.name || '').trim()) {
                this._fail(400, label + 'a name is required.')
            }
            if (usesTemplate && names[block.name]) {
                this._fail(400, label + 'another block has the same name. The template page finds blocks by name.')
            }
            names[block.name] = true
            this._checkLengths(block, this.BLOCK_LENGTHS)
            for (var field in this.BLOCK_CHOICES) {
                if (field === 'type' || block[field]) {
                    this._checkChoice(block[field], this.BLOCK_CHOICES[field], label + field)
                }
            }
            if (block.parent_block && (!byId[block.parent_block] || !builder.canContain(byId[block.parent_block].type, block.type))) {
                this._fail(400, label + 'it cannot be placed there.')
            }
            this._checkBlockData(block, label)
        }
    },

    _checkBlockData: function (block, label) {
        var isList = block.type === 'bullet_list' || block.type === 'numbered_list'
        if (block.type === 'table' && !block.columns) {
            this._fail(400, label + 'choose at least one column.')
        }
        if (isList && !block.static_value && !(block.source_table && block.columns)) {
            this._fail(400, label + 'enter list items, or choose a table and a field.')
        }
        if ((block.type === 'table' || isList) && block.source_table) {
            // Placeholders are filled in when the page is built
            this._checkQuery(String(block.source_table), String(block.condition || '').replace(/\$\{[^}]+\}/g, ''), label + 'the condition')
        }
    },

    /**
     * Make a definition's saved blocks the same as the given ones, which must already be checked.
     */
    _writeBlocks: function (definitionId, blocks) {
        var fields = new ContentBuilder().BLOCK_FIELDS
        var savedIds = {}
        var keep = {}
        // A parent must exist before the blocks inside it. Nesting is at most three levels deep.
        var waiting = blocks.map(function (block, index) { return { block: block, order: (index + 1) * 10 } })
        while (waiting.length > 0) {
            var next = []
            for (var i = 0; i < waiting.length; i++) {
                var block = waiting[i].block
                if (block.parent_block && !savedIds[block.parent_block]) {
                    next.push(waiting[i])
                    continue
                }
                var id = this._writeBlock(definitionId, block, waiting[i].order, savedIds[block.parent_block] || '', fields)
                savedIds[block.id] = id
                keep[id] = true
            }
            if (next.length === waiting.length) {
                this._fail(400, 'Blocks cannot contain each other.')
            }
            waiting = next
        }

        var gr = new GlideRecordSecure(this.BLOCK)
        gr.addQuery('publishing_definition', definitionId)
        gr.query()
        while (gr.next()) {
            if (!keep[gr.getUniqueValue()]) {
                gr.deleteRecord()
            }
        }
    },

    _writeBlock: function (definitionId, block, order, parentId, fields) {
        var gr = new GlideRecordSecure(this.BLOCK)
        var exists = String(block.id).indexOf('new-') !== 0
        if (exists) {
            if (!gr.get(String(block.id)) || gr.getValue('publishing_definition') !== definitionId) {
                this._fail(409, 'Block "' + block.name + '" no longer exists. Reload the page design.')
            }
        } else {
            gr.initialize()
            gr.setValue('publishing_definition', definitionId)
        }
        for (var i = 0; i < fields.length; i++) {
            var value = block[fields[i]]
            // Fields that were not sent keep their value or default
            if (value !== undefined && value !== null) {
                gr.setValue(fields[i], typeof value === 'boolean' ? (value ? '1' : '0') : String(value))
            }
        }
        gr.setValue('parent_block', parentId)
        gr.setValue('order', order)
        var id = exists ? gr.update() : gr.insert()
        if (!id) {
            this._fail(500, 'ServiceNow did not save block "' + block.name + '". Reload the page design to see what was saved.')
        }
        return String(id)
    },

    // ----- Preview -----

    /**
     * Build a page for one record without sending it, using only data the user can read.
     * App admins can preview unsaved values: source_table, title_template, template_page_id,
     * connection_config and blocks.
     */
    getPreview: function (input) {
        var body = input.body
        var isDraft = !body.definition || body.blocks || body.title_template !== undefined || body.template_page_id !== undefined ||
            body.connection_config || body.source_table
        if (isDraft) {
            this._require(this.ADMIN_ROLE)
        }
        var saved = body.definition ? this.getDefinition({ id: String(body.definition) }) : {}
        var pick = function (field) { return String((body[field] !== undefined ? body[field] : saved[field]) || '') }

        var sourceTable = pick('source_table')
        var gr = sourceTable ? new GlideRecordSecure(sourceTable) : null
        if (!gr || !gr.isValid() || !gr.get(String(body.record || '')) || !gr.canRead()) {
            this._fail(404, 'Choose a record that you can read.')
        }

        var builder = new ContentBuilder({ readChecked: true })
        var drafts = body.blocks || null
        if (drafts) {
            drafts = drafts.map(function (block) {
                var copy = {}
                for (var field in block) {
                    copy[field] = block[field]
                }
                copy.sys_id = block.id
                return copy
            })
        }
        var definitionId = saved.id || 'unsaved'
        var title = builder._resolveTemplate(pick('title_template'), gr)
        var templateId = pick('template_page_id')
        var doc
        if (templateId) {
            if (!/^\d+$/.test(templateId)) {
                this._fail(400, 'Confluence page IDs contain only digits.')
            }
            var template = new ConfluencePublisher().getTemplate(pick('connection_config'), templateId)
            doc = builder.resolveTemplateDocument(template, builder.buildBlockMap(definitionId, gr, drafts), gr)
        } else {
            doc = builder.buildDocument(definitionId, gr, drafts)
        }
        return { title: title, document: doc, hidden: builder.hidden, record: gr.getDisplayValue() || '' }
    },

    // ----- Runs -----

    /**
     * Search runs, newest first. All filters are optional: status, definition, table, record, page, from, to.
     */
    getRuns: function (input) {
        var query = input.query
        var limit = Math.min(Math.max(parseInt(query.limit, 10) || 25, 1), 100)
        var offset = Math.max(parseInt(query.offset, 10) || 0, 0)
        var filters = []
        var equal = { status: 'status', definition: 'publishing_definition', table: 'source_table', record: 'source_id', page: 'page_id' }
        for (var name in equal) {
            if (query[name]) {
                filters.push([equal[name], '=', query[name]])
            }
        }
        if (query.from) {
            filters.push(['sys_created_on', '>=', this._dayStart(query.from)])
        }
        if (query.to) {
            filters.push(['sys_created_on', '<', this._dayStart(query.to, true)])
        }

        var ga = new GlideAggregate(this.RUN)
        ga.addAggregate('COUNT')
        var gr = new GlideRecordSecure(this.RUN)
        for (var f = 0; f < filters.length; f++) {
            ga.addQuery(filters[f][0], filters[f][1], filters[f][2])
            gr.addQuery(filters[f][0], filters[f][1], filters[f][2])
        }
        ga.query()
        gr.orderByDesc('sys_created_on')
        gr.orderBy('sys_id')
        gr.chooseWindow(offset, offset + limit)
        gr.query()

        var runs = []
        var records = {}
        while (gr.next()) {
            runs.push(this._runValues(gr, records))
        }
        return { runs: runs, total: ga.next() ? parseInt(ga.getAggregate('COUNT'), 10) : 0, offset: offset, limit: limit }
    },

    getRun: function (input) {
        var gr = this._load(this.RUN, input.id, 'Run')
        var run = this._runValues(gr, {})
        run.request_payload = gr.getValue('request_payload') || ''
        return run
    },

    _runValues: function (gr, records) {
        var run = this._values(gr, this.RUN_FIELDS)
        run.custom_content = this._isTrue(run.custom_content)
        run.definition_label = gr.getDisplayValue('publishing_definition') || run.definition_name
        run.created = gr.getDisplayValue('sys_created_on') || ''
        run.updated = gr.getDisplayValue('sys_updated_on') || ''
        run.next_attempt_label = gr.getDisplayValue('next_attempt') || ''
        var key = run.source_table + '/' + run.source_id
        records[key] = records[key] || this._recordLabel(run.source_table, run.source_id)
        run.record = records[key]
        return run
    },

    /**
     * Name of a source record, if the user can read it.
     * @returns {object} { state: 'ok' | 'hidden' | 'missing' | 'none', label }
     */
    _recordLabel: function (table, id) {
        if (!table || !id) {
            return { state: 'none', label: '' }
        }
        var gr = new GlideRecord(table)
        if (!gr.isValid() || !gr.get(id)) {
            return { state: 'missing', label: '' }
        }
        return gr.canRead() ? { state: 'ok', label: gr.getDisplayValue() || id } : { state: 'hidden', label: '' }
    },

    /**
     * Progress of background publishing: what is still waiting, and what has finished since a time.
     */
    getProgress: function (input) {
        var result = { queued: 0, in_progress: 0, success: 0, error: 0, skipped: 0 }
        for (var status in result) {
            var ga = new GlideAggregate(this.RUN)
            ga.addAggregate('COUNT')
            ga.addQuery('status', status)
            if (input.query.definition) {
                ga.addQuery('publishing_definition', input.query.definition)
            }
            if (status !== 'queued' && status !== 'in_progress') {
                ga.addQuery('sys_updated_on', '>=', input.query.since || new GlideDateTime().getValue())
            }
            ga.query()
            result[status] = ga.next() ? parseInt(ga.getAggregate('COUNT'), 10) : 0
        }
        return result
    },

    retryRuns: function (input) {
        var ids = input.body.ids
        if (!ids || !ids.length || ids.length > 100) {
            this._fail(400, 'Choose between 1 and 100 runs.')
        }
        var started = new GlideDateTime().getValue()
        var result = new ConfluencePublisher().retryRuns([].concat(ids).map(String))
        result.started = started
        return result
    },

    // ----- Connections -----

    getConnections: function () {
        var isAdmin = gs.hasRole(this.ADMIN_ROLE)
        var used = this._countBy(this.DEFINITION, 'connection_config')
        var connections = []
        var gr = new GlideRecordSecure(this.CONNECTION)
        gr.orderBy('name')
        gr.query()
        while (gr.next()) {
            var id = gr.getUniqueValue()
            if (isAdmin) {
                var values = this._values(gr, this.CONNECTION_FIELDS)
                values.oauth_name = gr.getDisplayValue('oauth_entity') || ''
                values.version = gr.getValue('sys_mod_count') || '0'
                values.definitions = used[id] || 0
                connections.push(values)
            } else {
                connections.push({ id: id, name: gr.getValue('name') || '', default_space_key: gr.getValue('default_space_key') || '' })
            }
        }
        return { connections: connections }
    },

    /**
     * Names of the OAuth records a connection can use. Never their contents.
     */
    getCredentials: function () {
        this._require(this.ADMIN_ROLE)
        var credentials = []
        var gr = new GlideRecord('oauth_entity')
        gr.orderBy('name')
        gr.setLimit(200)
        gr.query()
        while (gr.next()) {
            credentials.push({ id: gr.getUniqueValue(), name: gr.getValue('name') || '' })
        }
        return { credentials: credentials }
    },

    saveConnection: function (input) {
        this._require(this.ADMIN_ROLE)
        var body = input.body
        var required = { name: 'Name', site_url: 'Site URL', cloud_id: 'Cloud ID', oauth_entity: 'OAuth credentials' }
        for (var field in required) {
            if (!body[field] || !String(body[field]).trim()) {
                this._fail(400, required[field] + ' is required.')
            }
        }
        this._checkLengths(body, { name: 100, site_url: 1024, cloud_id: 100, default_space_key: 40 })
        if (!/^https:\/\//i.test(String(body.site_url).trim())) {
            this._fail(400, 'Site URL must start with https://')
        }
        if (!/^[\w-]+$/.test(String(body.cloud_id).trim())) {
            this._fail(400, 'Cloud ID contains only letters, digits and dashes.')
        }
        var oauthGr = new GlideRecord('oauth_entity')
        if (!oauthGr.get(String(body.oauth_entity))) {
            this._fail(400, 'The OAuth credentials record was not found.')
        }

        var gr
        if (input.id) {
            gr = this._load(this.CONNECTION, input.id, 'Connection')
            if (String(body.version) !== (gr.getValue('sys_mod_count') || '0')) {
                this._fail(409, 'Someone else changed this connection. Reload it to see the latest version.')
            }
        } else {
            gr = new GlideRecordSecure(this.CONNECTION)
            gr.initialize()
        }
        for (var i = 0; i < this.CONNECTION_FIELDS.length; i++) {
            gr.setValue(this.CONNECTION_FIELDS[i], String(body[this.CONNECTION_FIELDS[i]] || '').trim())
        }
        var id = input.id ? gr.update() : gr.insert()
        if (!id) {
            this._fail(500, 'ServiceNow did not save the connection.')
        }
        return { id: String(id) }
    },

    deleteConnection: function (input) {
        this._require(this.ADMIN_ROLE)
        var gr = this._load(this.CONNECTION, input.id, 'Connection')
        if (this._count(this.DEFINITION, { connection_config: input.id }) > 0) {
            this._fail(409, 'Definitions still use this connection. Change or delete them first.')
        }
        if (!gr.deleteRecord()) {
            this._fail(500, 'ServiceNow did not delete the connection.')
        }
        return { deleted: true }
    },

    testConnection: function (input) {
        this._require(this.ADMIN_ROLE)
        this._load(this.CONNECTION, input.id, 'Connection')
        return new ConfluencePublisher().testConnection(input.id)
    },

    getSpaces: function (input) {
        this._require(this.ADMIN_ROLE)
        this._load(this.CONNECTION, input.id, 'Connection')
        return { spaces: new ConfluencePublisher().listSpaces(input.id) }
    },

    type: 'LuxService'
}
