var ConfluencePublisher = Class.create()
ConfluencePublisher.prototype = {
    QUEUE_EVENT: 'x_2356682_conflu_0.publish_queued',
    BATCH_SIZE: 20,
    DEFAULT_MAX_RECORDS: 100,
    MAX_RETRIES: 3,
    STALE_AFTER_SECONDS: 1800,

    initialize: function () {
        // Both keyed by Atlassian cloud ID
        this._oauthEntityIds = {}
        this._accessTokens = {}
    },

    /**
     * Publish source records to Confluence using one of three content strategies:
     *
     * 1. TEMPLATE MODE: template_page_id is set on the definition.
     *    Fetches the template page from Confluence, resolves ${placeholder} tokens
     *    using content blocks (by name match) and/or source record field values.
     *
     * 2. CONTENT BLOCKS MODE: No template_page_id, but content blocks exist.
     *    Assembles all content blocks sequentially into a full ADF document.
     *
     * 3. CUSTOM ADF MODE: A custom ADF object is passed as the second parameter.
     *    Uses the provided ADF directly as the page body (per record, with
     *    ${field} placeholders resolved in text nodes).
     *
     * Modes 1 and 2 run in the background: each record becomes a 'queued' Publish Run, which
     * processQueue() works through. Custom ADF is not stored, so mode 3 runs immediately.
     * Anything that stops publishing is shown to the user and saved as an error Publish Run.
     *
     * @param {string} definitionSysId - sys_id of the publishing definition
     * @param {object} [customAdf] - optional ADF document object for custom mode
     */
    publish: function (definitionSysId, customAdf) {
        if (customAdf) {
            this._publishCustomAdf(definitionSysId, customAdf)
            return
        }
        var result = this.startPublish(definitionSysId)
        if (result.error) {
            gs.addErrorMessage(result.error)
        } else if (result.count === 0) {
            gs.addInfoMessage('No records that you can see match the condition. Nothing to publish.')
        } else {
            gs.addInfoMessage('Publishing ' + result.count + ' record(s) in the background. Results appear under Publish Runs.')
        }
    },

    /**
     * Queue every record that matches a definition's condition.
     * A problem that stops publishing is returned, and saved as an error Publish Run.
     * @returns {object} { count, error }
     */
    startPublish: function (definitionSysId) {
        var definition
        var sourceIds
        try {
            definition = this._getDefinition(definitionSysId)
            this._getConnectionConfig(definition.connection_config)
            sourceIds = this._getSourceIds(definition)
        } catch (e) {
            return { count: 0, error: this._finishRun(definitionSysId, '', '', this._failure(e)).error_message }
        }
        if (sourceIds.length > 0) {
            this._queueRecords(definition, sourceIds)
        }
        return { count: sourceIds.length, error: '' }
    },

    _publishCustomAdf: function (definitionSysId, customAdf) {
        var context
        var sourceIds
        try {
            var definition = this._getDefinition(definitionSysId)
            this._getConnectionConfig(definition.connection_config)
            sourceIds = this._getSourceIds(definition)
            context = this._prepare(definitionSysId, customAdf)
        } catch (e) {
            var failure = this._failure(e)
            failure.custom_content = true
            gs.addErrorMessage(this._finishRun(definitionSysId, '', '', failure).error_message)
            return
        }
        if (sourceIds.length === 0) {
            gs.addInfoMessage('No records that you can see match the condition. Nothing to publish.')
            return
        }

        var counts = { success: 0, skipped: 0, error: 0 }
        for (var i = 0; i < sourceIds.length; i++) {
            counts[this._publishRecord(context, context.definition.source_table, sourceIds[i]).status]++
        }
        if (counts.success > 0) {
            gs.addInfoMessage('Successfully published ' + counts.success + ' page(s) to Confluence.')
        }
        if (counts.skipped > 0) {
            gs.addInfoMessage('Skipped ' + counts.skipped + ' record(s) because of the definition\'s mode.')
        }
        if (counts.error > 0) {
            gs.addErrorMessage(counts.error + ' page(s) failed to publish. Check Publish Runs for details.')
        }
    },

    /**
     * Put failed runs back in the queue.
     * @param {Array} runIds
     * @returns {object} { queued: number, refused: [{ id, reason }] }
     */
    retryRuns: function (runIds) {
        var result = { queued: 0, refused: [] }
        var definitionIds = {}
        for (var i = 0; i < runIds.length; i++) {
            var gr = new GlideRecord('x_2356682_conflu_0_publish_run')
            var reason = gr.get(runIds[i]) ? this._retryProblem(gr) : 'The run was not found.'
            if (reason) {
                result.refused.push({ id: runIds[i], reason: reason })
                continue
            }
            gr.setValue('status', 'queued')
            gr.setValue('retry_count', 0)
            gr.setValue('next_attempt', '')
            gr.setValue('error_message', '')
            gr.update()
            definitionIds[gr.getValue('publishing_definition')] = true
            result.queued++
        }
        for (var definitionSysId in definitionIds) {
            gs.eventQueue(this.QUEUE_EVENT, null, definitionSysId, '')
        }
        return result
    },

    /**
     * @returns {string} why a run cannot be retried, or an empty string
     */
    _retryProblem: function (runGr) {
        if (runGr.getValue('status') !== 'error') {
            return 'Only failed runs can be retried.'
        }
        if (runGr.getValue('custom_content') === '1' || runGr.getValue('custom_content') === 'true') {
            return 'The page content came from a script and was not stored.'
        }
        if (!runGr.getValue('source_id')) {
            return 'Publishing stopped before it reached a record. Publish the definition again.'
        }
        try {
            this._getDefinition(runGr.getValue('publishing_definition'))
        } catch (e) {
            return e.message
        }
        var waitingGr = new GlideRecord('x_2356682_conflu_0_publish_run')
        waitingGr.addQuery('publishing_definition', runGr.getValue('publishing_definition'))
        waitingGr.addQuery('source_id', runGr.getValue('source_id'))
        waitingGr.addQuery('status', 'queued')
        waitingGr.setLimit(1)
        waitingGr.query()
        return waitingGr.next() ? 'This record is already waiting to be published.' : ''
    },

    /**
     * Publish one matching record right away, even if the definition is not active yet.
     * The caller must check that the user may change the definition.
     * @returns {object} see publishRecord()
     */
    testPublish: function (definitionSysId, sourceSysId) {
        var sourceTable = ''
        try {
            var definition = this._getDefinition(definitionSysId, true)
            sourceTable = definition.source_table
            var gr = this._getSourceQuery(definition)
            gr.addQuery('sys_id', sourceSysId)
            gr.query()
            if (!gr.next() || !gr.canRead()) {
                throw new Error('Choose a record that matches the condition and that you can read.')
            }
            var context = this._prepare(definitionSysId, null, true)
            context.noRetry = true
            return this._publishRecord(context, sourceTable, sourceSysId)
        } catch (e) {
            var failure = this._failure(e)
            failure.retryAfter = null
            return this._finishRun(definitionSysId, sourceTable, sourceSysId, failure)
        }
    },

    /**
     * Check that a Connection Config can sign in and reach its default space.
     * @returns {object} { ok, message }
     */
    testConnection: function (connectionConfigSysId) {
        try {
            var config = this._getConnectionConfig(connectionConfigSysId)
            var spaces = this._getJson(config.cloud_id, '/api/v2/spaces?limit=1', 'read spaces')
            if (!spaces) {
                throw new Error('Confluence has no site with Cloud ID "' + config.cloud_id + '".')
            }
            if (config.default_space_key) {
                this._getSpaceId(config.cloud_id, config.default_space_key)
                return { ok: true, message: 'Connected. Space "' + config.default_space_key + '" was found.' }
            }
            return { ok: true, message: 'Connected.' }
        } catch (e) {
            return { ok: false, message: this._failure(e).error_message }
        }
    },

    /**
     * Content of a Confluence template page. Throws if it cannot be read.
     */
    getTemplate: function (connectionConfigSysId, templatePageId) {
        return this._fetchTemplateBody(this._getConnectionConfig(connectionConfigSysId).cloud_id, templatePageId)
    },

    /**
     * Spaces the connection's credentials can see, up to 1000. Throws if they cannot be read.
     * @returns {Array} [{ key, name }]
     */
    listSpaces: function (connectionConfigSysId) {
        var config = this._getConnectionConfig(connectionConfigSysId)
        var spaces = []
        var path = '/api/v2/spaces?limit=250'
        for (var i = 0; path && i < 4; i++) {
            var body = this._getJson(config.cloud_id, path, 'read spaces') || {}
            var results = body.results || []
            for (var r = 0; r < results.length; r++) {
                spaces.push({ key: results[r].key, name: results[r].name })
            }
            path = body._links && body._links.next ? body._links.next.replace(/^\/wiki/, '') : ''
        }
        return spaces
    },

    /**
     * Number of records publish() would publish. Throws if the definition cannot be published.
     */
    countRecords: function (definitionSysId) {
        return this._getSourceIds(this._getDefinition(definitionSysId)).length
    },

    _queueRecords: function (definition, sourceIds) {
        // A record that is already waiting does not need a second run
        var waiting = {}
        var gr = new GlideRecord('x_2356682_conflu_0_publish_run')
        gr.addQuery('publishing_definition', definition.sys_id)
        gr.addQuery('status', 'queued')
        gr.query()
        while (gr.next()) {
            waiting[gr.getValue('source_id')] = true
        }

        for (var i = 0; i < sourceIds.length; i++) {
            if (!waiting[sourceIds[i]]) {
                this._savePublishRun({
                    publishing_definition: definition.sys_id,
                    source_table: definition.source_table,
                    source_id: sourceIds[i],
                    status: 'queued'
                })
            }
        }
        gs.eventQueue(this.QUEUE_EVENT, null, definition.sys_id, '')
    },

    /**
     * Publish a batch of a definition's queued runs, then queue the next batch if any are left.
     * Called for QUEUE_EVENT, whose event queue handles one event at a time.
     */
    processQueue: function (definitionSysId) {
        var ready = this._getReadyRunIds(definitionSysId)
        if (ready.length === 0) {
            return
        }

        var context
        var setupFailure
        try {
            context = this._prepare(definitionSysId)
        } catch (e) {
            setupFailure = this._failure(e)
        }

        for (var i = 0; i < ready.length && i < this.BATCH_SIZE; i++) {
            var runGr = new GlideRecord('x_2356682_conflu_0_publish_run')
            if (!runGr.get(ready[i]) || runGr.getValue('status') !== 'queued') {
                continue
            }
            var sourceTable = runGr.getValue('source_table')
            var sourceSysId = runGr.getValue('source_id')
            if (setupFailure) {
                this._finishRun(definitionSysId, sourceTable, sourceSysId, setupFailure, runGr)
            } else {
                runGr.setValue('status', 'in_progress')
                runGr.update()
                if (this._publishRecord(context, sourceTable, sourceSysId, runGr).status === 'queued') {
                    // Confluence is busy. resumeQueue() starts the remaining runs later.
                    return
                }
            }
        }

        if (ready.length > this.BATCH_SIZE) {
            gs.eventQueue(this.QUEUE_EVENT, null, definitionSysId, '')
        }
    },

    /**
     * Restart queued runs that are due, such as retries, and close runs that were interrupted.
     * Called by a scheduled job.
     */
    resumeQueue: function () {
        var staleTime = this._timeFromNow(-this.STALE_AFTER_SECONDS)
        var staleGr = new GlideRecord('x_2356682_conflu_0_publish_run')
        staleGr.addQuery('status', 'in_progress')
        staleGr.query()
        while (staleGr.next()) {
            if (staleGr.getValue('sys_updated_on') < staleTime) {
                staleGr.setValue('status', 'error')
                staleGr.setValue('error_message', 'Publishing was interrupted. Check whether the page was updated, then publish again.')
                staleGr.update()
            }
        }

        var definitionIds = {}
        var gr = new GlideRecord('x_2356682_conflu_0_publish_run')
        gr.addQuery('status', 'queued')
        gr.query()
        while (gr.next()) {
            if (this._isDue(gr)) {
                definitionIds[gr.getValue('publishing_definition')] = true
            }
        }
        for (var definitionSysId in definitionIds) {
            gs.eventQueue(this.QUEUE_EVENT, null, definitionSysId, '')
        }
    },

    _getReadyRunIds: function (definitionSysId) {
        var ids = []
        var gr = new GlideRecord('x_2356682_conflu_0_publish_run')
        gr.addQuery('publishing_definition', definitionSysId)
        gr.addQuery('status', 'queued')
        gr.orderBy('sys_created_on')
        gr.query()
        while (gr.next()) {
            if (this._isDue(gr)) {
                ids.push(gr.getUniqueValue())
            }
        }
        return ids
    },

    _isDue: function (runGr) {
        return (runGr.getValue('next_attempt') || '') <= this._timeFromNow(0)
    },

    /**
     * @returns {string} UTC date and time in the format fields store, which sorts correctly as text
     */
    _timeFromNow: function (seconds) {
        var time = new GlideDateTime()
        time.addSeconds(seconds)
        return time.getValue()
    },

    /**
     * Publish one record. Used by the "Publish Record to Confluence" subflow.
     * Never throws: every failure is returned and saved as an error Publish Run.
     * If Confluence is busy, the record is queued to be retried in the background instead.
     *
     * @param {string} definitionSysId - sys_id of the publishing definition
     * @param {string} sourceTable - table of the record to publish
     * @param {string} sourceSysId - sys_id of the record to publish
     * @returns {object} { status: 'success' | 'skipped' | 'queued' | 'error', page_id, page_url, error_message }
     */
    publishRecord: function (definitionSysId, sourceTable, sourceSysId) {
        var context
        try {
            context = this._prepare(definitionSysId)
        } catch (e) {
            return this._finishRun(definitionSysId, sourceTable, sourceSysId, this._failure(e))
        }
        return this._publishRecord(context, sourceTable, sourceSysId)
    },

    /**
     * Load everything that is shared by all records of a definition.
     * Throws an Error with a user-readable message if publishing cannot start.
     */
    _prepare: function (definitionSysId, customAdf, allowInactive) {
        var definition = this._getDefinition(definitionSysId, allowInactive)
        var config = this._getConnectionConfig(definition.connection_config)

        var spaceKey = definition.target_space_key || config.default_space_key
        if (!spaceKey) {
            throw new Error('No space key configured. Set a Target Space Key on the Publishing Definition or a Default Space Key on the Connection Config.')
        }

        var contentStrategy = this._determineContentStrategy(definition, customAdf)
        return {
            definition: definition,
            config: config,
            spaceId: this._getSpaceId(config.cloud_id, spaceKey, definition.parent_page_id),
            contentStrategy: contentStrategy,
            templateAdf: contentStrategy.mode === 'template' ? this._fetchTemplateBody(config.cloud_id, definition.template_page_id) : null,
            customAdf: customAdf,
            contentBuilder: new ContentBuilder()
        }
    },

    /**
     * Determine which content strategy to use based on configuration.
     * @returns {object} { mode: 'template' | 'content_blocks' | 'custom_adf' }
     */
    _determineContentStrategy: function (definition, customAdf) {
        // Priority 1: Custom ADF passed as parameter
        if (customAdf && typeof customAdf === 'object' && customAdf.type === 'doc') {
            return { mode: 'custom_adf' }
        }

        // Priority 2: Template page is configured
        if (definition.template_page_id) {
            return { mode: 'template' }
        }

        // Priority 3: Content blocks only (default)
        return { mode: 'content_blocks' }
    },

    /**
     * Build the ADF body for a single record based on the active content strategy.
     */
    _buildAdfBody: function (contentStrategy, definition, sourceGr, contentBuilder, templateAdf, customAdf) {
        var definitionSysId = definition.sys_id

        switch (contentStrategy.mode) {
            case 'template':
                // Build a map of content blocks keyed by name
                var blockMap = contentBuilder.buildBlockMap(definitionSysId, sourceGr)
                // Resolve the template: replace ${placeholder} with block output or field values
                var resolvedDoc = contentBuilder.resolveTemplateDocument(templateAdf, blockMap, sourceGr)
                return JSON.stringify(resolvedDoc)

            case 'custom_adf':
                // Deep-clone the custom ADF and resolve any ${field} placeholders in text nodes
                var resolvedCustom = contentBuilder.resolveTemplateDocument(customAdf, {}, sourceGr)
                return JSON.stringify(resolvedCustom)

            case 'content_blocks':
            default:
                // Assemble all content blocks sequentially
                var adfDoc = contentBuilder.buildDocument(definitionSysId, sourceGr)
                return JSON.stringify(adfDoc)
        }
    },

    /**
     * Publish one record and save the outcome as a Publish Run.
     * @param {GlideRecord} [runGr] - the queued run to update; otherwise a new run is saved
     * @returns {object} see publishRecord()
     */
    _publishRecord: function (context, sourceTable, sourceSysId, runGr) {
        var outcome
        try {
            var sourceGr = new GlideRecord(sourceTable)
            if (!sourceGr.get(sourceSysId)) {
                throw new Error('Source record not found: ' + sourceTable + '/' + sourceSysId)
            }
            outcome = this._sendPage(context, sourceGr)
        } catch (e) {
            outcome = this._failure(e)
            if (context.customAdf || context.noRetry) {
                // Custom ADF is not stored, so it cannot be retried later
                outcome.retryAfter = null
            }
        }
        outcome.custom_content = Boolean(context.customAdf)
        return this._finishRun(context.definition.sys_id, sourceTable, sourceSysId, outcome, runGr)
    },

    /**
     * @returns {object} Publish Run field values describing what happened
     */
    _sendPage: function (context, sourceGr) {
        var definition = context.definition
        var cloudId = context.config.cloud_id

        var title = this._resolveTemplate(definition.title_template, sourceGr)
        var operation = this._determineOperation(definition, sourceGr, context.spaceId, title, cloudId)
        if (operation.action === 'skip') {
            return { status: 'skipped', error_message: 'Operation skipped based on mode/strategy' }
        }

        var adfBody = this._buildAdfBody(context.contentStrategy, definition, sourceGr, context.contentBuilder, context.templateAdf, context.customAdf)
        var response = operation.action === 'create'
            ? this._createPage(cloudId, context.spaceId, title, adfBody, definition.parent_page_id)
            : this._updatePage(cloudId, operation.pageId, title, adfBody, operation.version, definition.version_message_template, sourceGr)

        if (!this._isSuccess(response)) {
            return {
                status: 'error',
                operation: operation.action,
                http_status: response.statusCode,
                error_message: this._responseError(response),
                request_payload: JSON.stringify(operation.action === 'create'
                    ? { spaceId: context.spaceId, title: title }
                    : { pageId: operation.pageId, title: title })
            }
        }

        var page = JSON.parse(response.body)
        var pageId = page.id || ''
        var version = page.version && page.version.number ? String(page.version.number) : '1'
        this._upsertPageLink(sourceGr.getTableName(), sourceGr.getUniqueValue(), pageId, definition.sys_id, version)
        return {
            status: 'success',
            operation: operation.action,
            http_status: response.statusCode,
            page_id: pageId,
            page_url: page._links && page._links.base ? page._links.base + page._links.webui : '',
            version: version
        }
    },

    /**
     * Describe a caught error. retryAfter is a number of seconds if trying again later may work.
     */
    _failure: function (e) {
        var retryAfter = e && typeof e.retryAfter === 'number' ? e.retryAfter : null
        return { status: 'error', error_message: (e && e.message) || String(e), retryAfter: retryAfter }
    },

    /**
     * Save the outcome of a run, putting it back in the queue if it can be retried.
     * @returns {object} see publishRecord()
     */
    _finishRun: function (definitionSysId, sourceTable, sourceSysId, outcome, runGr) {
        var retries = runGr ? parseInt(runGr.getValue('retry_count') || '0', 10) : 0
        var willRetry = typeof outcome.retryAfter === 'number' && Boolean(sourceSysId) && retries < this.MAX_RETRIES
        var status = willRetry ? 'queued' : outcome.status

        this._savePublishRun({
            publishing_definition: definitionSysId,
            source_table: sourceTable,
            source_id: sourceSysId,
            custom_content: outcome.custom_content,
            status: status,
            operation: outcome.operation,
            http_status: outcome.http_status,
            page_id: outcome.page_id,
            page_url: outcome.page_url,
            version: outcome.version,
            error_message: outcome.error_message,
            request_payload: outcome.request_payload,
            retry_count: willRetry ? retries + 1 : retries,
            // Wait 1, 2, then 4 minutes, or longer if Confluence asks for it
            next_attempt: willRetry ? this._timeFromNow(Math.max(outcome.retryAfter, 60 * Math.pow(2, retries))) : ''
        }, runGr)

        return {
            status: status,
            page_id: outcome.page_id || '',
            page_url: outcome.page_url || '',
            error_message: status === 'skipped' ? '' : outcome.error_message || ''
        }
    },

    /**
     * Fetch the ADF body of a Confluence template page.
     * Uses the v2 API with body-format=atlas_doc_format to retrieve the page
     * content as an ADF JSON document.
     *
     * @param {string} cloudId - Atlassian cloud ID
     * @param {string} templatePageId - Confluence page ID of the template
     * @returns {object} Parsed ADF document. Throws if it cannot be read.
     */
    _fetchTemplateBody: function (cloudId, templatePageId) {
        var page = this._getJson(cloudId, '/api/v2/pages/' + templatePageId + '?body-format=atlas_doc_format', 'read template page ' + templatePageId)
        if (!page) {
            throw new Error('Template page ' + templatePageId + ' was not found in Confluence.')
        }
        if (!page.body || !page.body.atlas_doc_format || !page.body.atlas_doc_format.value) {
            throw new Error('Template page ' + templatePageId + ' has no readable content.')
        }
        return JSON.parse(page.body.atlas_doc_format.value)
    },

    _determineOperation: function (definition, sourceGr, spaceId, title, cloudId) {
        var mode = definition.mode
        var strategy = definition.match_strategy
        var sourceSysId = sourceGr.getUniqueValue()
        var sourceTable = sourceGr.getTableName()

        var existingPage = null

        if (strategy === 'by_stored_page_id') {
            var linkGr = new GlideRecord('x_2356682_conflu_0_page_link')
            linkGr.addQuery('source_table', sourceTable)
            linkGr.addQuery('source_id', sourceSysId)
            linkGr.addQuery('publishing_definition', definition.sys_id)
            linkGr.query()
            if (linkGr.next()) {
                var storedPageId = linkGr.getValue('confluence_page_id')
                if (storedPageId) {
                    var pageDetails = this._getPageDetails(cloudId, storedPageId)
                    // A trashed or archived page is still returned, but cannot be updated
                    if (pageDetails && (!pageDetails.status || pageDetails.status === 'current')) {
                        existingPage = {
                            pageId: storedPageId,
                            version: pageDetails.version && pageDetails.version.number ? pageDetails.version.number : 1
                        }
                    }
                }
            }
        } else if (strategy === 'by_title_in_space') {
            var foundPage = this._findPageByTitle(cloudId, spaceId, title)
            if (foundPage) {
                existingPage = {
                    pageId: foundPage.id,
                    version: foundPage.version && foundPage.version.number ? foundPage.version.number : 1
                }
                if (mode !== 'create') {
                    this._checkPageOwner(definition, sourceTable, sourceSysId, foundPage.id, title)
                }
            }
        }

        if (mode === 'create') {
            return existingPage ? { action: 'skip' } : { action: 'create' }
        } else if (mode === 'update') {
            return !existingPage ? { action: 'skip' } : { action: 'update', pageId: existingPage.pageId, version: existingPage.version }
        } else {
            return existingPage
                ? { action: 'update', pageId: existingPage.pageId, version: existingPage.version }
                : { action: 'create' }
        }
    },

    /**
     * Throw unless a page found by title may be overwritten. It may be if this definition already
     * published this record to it, or if no record is linked to it and the definition allows taking over pages.
     */
    _checkPageOwner: function (definition, sourceTable, sourceSysId, pageId, title) {
        var isLinked = false
        var gr = new GlideRecord('x_2356682_conflu_0_page_link')
        gr.addQuery('confluence_page_id', pageId)
        gr.query()
        while (gr.next()) {
            isLinked = true
            if (gr.getValue('publishing_definition') === definition.sys_id && gr.getValue('source_table') === sourceTable && gr.getValue('source_id') === sourceSysId) {
                return
            }
        }
        if (isLinked) {
            throw new Error('The page "' + title + '" already belongs to another published record. Make the Title Template unique for each record.')
        }
        if (!definition.take_over_pages) {
            throw new Error('A page titled "' + title + '" already exists and was not published by this definition. Change the title, or select Take Over Existing Pages to replace it.')
        }
    },

    _createPage: function (cloudId, spaceId, title, adfBody, parentPageId) {
        var body = {
            spaceId: spaceId,
            status: 'current',
            title: title,
            body: { representation: 'atlas_doc_format', value: adfBody }
        }
        if (parentPageId) {
            body.parentId = parentPageId
        }
        return this._makeRequest('POST', cloudId, '/api/v2/pages', body)
    },

    _updatePage: function (cloudId, pageId, title, adfBody, currentVersion, versionMessageTemplate, sourceGr) {
        var versionMessage = versionMessageTemplate ? this._resolveTemplate(versionMessageTemplate, sourceGr) : 'Updated from ServiceNow'
        var body = {
            id: pageId,
            status: 'current',
            title: title,
            body: { representation: 'atlas_doc_format', value: adfBody },
            version: { number: currentVersion + 1, message: versionMessage }
        }
        return this._makeRequest('PUT', cloudId, '/api/v2/pages/' + pageId, body)
    },

    /**
     * Look up the numeric ID of a space, which the page APIs need.
     * Throws if every lookup fails.
     */
    _getSpaceId: function (cloudId, spaceKey, parentPageId) {
        var key = encodeURIComponent(spaceKey)
        var lookups = [
            { path: '/api/v2/spaces?keys=' + key, read: function (body) { return body.results && body.results[0] && body.results[0].id } }
        ]
        if (parentPageId) {
            // Most reliable for personal spaces
            lookups.push({ path: '/api/v2/pages/' + parentPageId, read: function (body) { return body.spaceId } })
        }
        lookups.push({ path: '/rest/api/space/' + key, read: function (body) { return body.id } })

        var failures = []
        for (var i = 0; i < lookups.length; i++) {
            var response = this._makeRequest('GET', cloudId, lookups[i].path)
            if (this._isSuccess(response)) {
                var spaceId = lookups[i].read(JSON.parse(response.body))
                if (spaceId) {
                    return String(spaceId)
                }
                failures.push('no match')
            } else {
                failures.push('HTTP ' + response.statusCode)
            }
        }
        throw new Error('Could not find Confluence space "' + spaceKey + '" (' + failures.join(', ') + '). Check the space key and that the OAuth credentials can access the space.')
    },

    /**
     * @returns {object|null} The current page with this title, or null if there is none
     */
    _findPageByTitle: function (cloudId, spaceId, title) {
        var found = this._getJson(cloudId, '/api/v2/spaces/' + spaceId + '/pages?title=' + encodeURIComponent(title) + '&status=current', 'search for page "' + title + '"')
        return (found && found.results && found.results[0]) || null
    },

    /**
     * @returns {object|null} The page, or null if Confluence says it does not exist
     */
    _getPageDetails: function (cloudId, pageId) {
        return this._getJson(cloudId, '/api/v2/pages/' + pageId, 'read page ' + pageId)
    },

    /**
     * GET a resource. Only a 404 counts as missing. Any other failure throws, so that an outage or
     * a permission problem is never mistaken for a page that does not exist.
     * @param {string} purpose - completes the sentence "Could not ..."
     */
    _getJson: function (cloudId, path, purpose) {
        var response = this._makeRequest('GET', cloudId, path)
        if (response.statusCode === 404) {
            return null
        }
        if (!this._isSuccess(response)) {
            throw new Error('Could not ' + purpose + ' (HTTP ' + response.statusCode + '): ' + this._responseError(response))
        }
        return JSON.parse(response.body)
    },

    _isSuccess: function (response) {
        return response.statusCode >= 200 && response.statusCode < 300
    },

    /**
     * The most useful error text in a Confluence response.
     */
    _responseError: function (response) {
        try {
            var body = JSON.parse(response.body)
            var first = (body.errors && body.errors[0]) || {}
            return first.detail || first.title || body.message || body.title || response.body
        } catch (e) {
            return response.body || 'No response from Confluence'
        }
    },

    _makeRequest: function (method, cloudId, path, body) {
        // Outside _send: a credential problem stops publishing instead of looking like a failed request
        var response = this._send(method, cloudId, path, body, this._getAccessToken(cloudId))
        if (response.statusCode === 401) {
            // The token may have expired
            delete this._accessTokens[cloudId]
            response = this._send(method, cloudId, path, body, this._getAccessToken(cloudId))
        }
        this._throwIfBusy(response.statusCode, response.retryAfter)
        return response
    },

    /**
     * 429 (too many requests) and 503 (unavailable) mean Confluence did not handle the request, so it is
     * safe to repeat later. Scoped scripts cannot pause, so the retry goes through the queue.
     */
    _throwIfBusy: function (statusCode, retryAfter) {
        if (statusCode === 429 || statusCode === 503) {
            var error = new Error('Confluence is busy or unavailable (HTTP ' + statusCode + ').')
            // Retry-After can also be a date; the default delay is used for those. Never wait more than an hour.
            error.retryAfter = Math.min(parseInt(retryAfter, 10) || 0, 3600)
            throw error
        }
    },

    _send: function (method, cloudId, path, body, token) {
        try {
            var rm = new sn_ws.RESTMessageV2()
            rm.setEndpoint('https://api.atlassian.com/ex/confluence/' + cloudId + '/wiki' + path)
            rm.setHttpMethod(method)
            rm.setRequestHeader('Authorization', 'Bearer ' + token)
            rm.setRequestHeader('Content-Type', 'application/json')
            rm.setRequestHeader('Accept', 'application/json')

            if (body) {
                // ServiceNow would take ${...} in the page for a variable of the message, and blank it
                rm.setRequestBody(JSON.stringify(body).replace(/\$\{/g, '\\u0024{'))
            }

            var response = rm.execute()
            return {
                statusCode: response.getStatusCode(),
                body: response.getBody(),
                retryAfter: response.getHeader('Retry-After')
            }
        } catch (e) {
            var message = this._failure(e).error_message
            gs.error('ConfluencePublisher: ' + method + ' ' + path + ' failed - ' + message)
            return {
                statusCode: 0,
                body: 'Exception: ' + message
            }
        }
    },

    /**
     * Get an access token for an Atlassian site, using the OAuth credentials chosen on its Connection Config.
     * The token is requested manually because Atlassian requires an 'audience' parameter.
     * Cached for the lifetime of this instance. Throws if no token can be obtained.
     */
    _getAccessToken: function (cloudId) {
        if (this._accessTokens[cloudId]) {
            return this._accessTokens[cloudId]
        }

        var entityGr = new GlideRecord('oauth_entity')
        if (!entityGr.get(this._oauthEntityIds[cloudId])) {
            throw new Error('The OAuth credentials record chosen on the Connection Config was not found.')
        }
        var clientId = entityGr.getValue('client_id')
        var clientSecret = entityGr.getElement('client_secret').getDecryptedValue()
        var tokenUrl = entityGr.getValue('token_url')
        if (!clientId || !clientSecret || !tokenUrl) {
            throw new Error('The OAuth credentials "' + entityGr.getValue('name') + '" need a Client ID, Client Secret and Token URL.')
        }

        var rm = new sn_ws.RESTMessageV2()
        rm.setEndpoint(tokenUrl)
        rm.setHttpMethod('POST')
        rm.setRequestHeader('Content-Type', 'application/json')
        rm.setRequestBody(JSON.stringify({
            grant_type: 'client_credentials',
            client_id: clientId,
            client_secret: clientSecret,
            audience: 'api.atlassian.com'
        }))

        var response = rm.execute()
        var statusCode = response.getStatusCode()
        this._throwIfBusy(statusCode, response.getHeader('Retry-After'))
        var token = statusCode === 200 && JSON.parse(response.getBody()).access_token
        if (!token) {
            throw new Error('Atlassian refused the OAuth credentials "' + entityGr.getValue('name') + '" (HTTP ' + statusCode + '). Check the Client ID and Client Secret.')
        }
        this._accessTokens[cloudId] = token
        return token
    },

    /**
     * Load a publishing definition. Throws if it is missing, or if it is inactive and that is not allowed.
     */
    _getDefinition: function (definitionSysId, allowInactive) {
        var gr = new GlideRecord('x_2356682_conflu_0_publishing_definition')
        if (!gr.get(definitionSysId)) {
            throw new Error('Publishing definition not found.')
        }
        if (!allowInactive && gr.getValue('active') !== '1' && gr.getValue('active') !== 'true') {
            throw new Error('Publishing definition "' + gr.getValue('name') + '" is not active.')
        }
        return {
            sys_id: definitionSysId,
            name: gr.getValue('name') || '',
            connection_config: gr.getValue('connection_config') || '',
            source_table: gr.getValue('source_table') || '',
            target_space_key: gr.getValue('target_space_key') || '',
            parent_page_id: gr.getValue('parent_page_id') || '',
            template_page_id: gr.getValue('template_page_id') || '',
            title_template: gr.getValue('title_template') || '',
            mode: gr.getValue('mode') || 'upsert',
            match_strategy: gr.getValue('match_strategy') || 'by_stored_page_id',
            version_message_template: gr.getValue('version_message_template') || '',
            // The condition builder ends its queries with ^EQ
            condition: (gr.getValue('condition') || '').replace(/\^?EQ$/, ''),
            max_records: parseInt(gr.getValue('max_records'), 10) || this.DEFAULT_MAX_RECORDS,
            take_over_pages: gr.getValue('take_over_pages') === '1'
        }
    },

    /**
     * Get the connection configuration for a publishing definition.
     * Reads the connection config record referenced by the definition.
     *
     * @param {string} connectionConfigSysId - sys_id of the connection config record
     * @returns {object} Connection config object. Throws if it is missing or incomplete.
     */
    _getConnectionConfig: function (connectionConfigSysId) {
        var gr = new GlideRecord('x_2356682_conflu_0_connection_config')
        if (!connectionConfigSysId || !gr.get(connectionConfigSysId)) {
            throw new Error('The Publishing Definition has no valid Connection Config.')
        }
        var cloudId = gr.getValue('cloud_id')
        if (!cloudId) {
            throw new Error('Connection Config "' + gr.getValue('name') + '" has no Cloud ID.')
        }
        if (!gr.getValue('oauth_entity')) {
            throw new Error('Connection Config "' + gr.getValue('name') + '" has no OAuth Credentials.')
        }
        this._oauthEntityIds[cloudId] = gr.getValue('oauth_entity')

        return {
            name: gr.getValue('name') || '',
            site_url: gr.getValue('site_url') || '',
            default_space_key: gr.getValue('default_space_key') || '',
            cloud_id: cloudId
        }
    },

    /**
     * sys_ids of the records a bulk publish covers. Runs as the current user, so records hidden from them
     * by a query business rule are left out, but access rules (ACLs) are not checked. Throws rather than publish more than intended.
     */
    _getSourceIds: function (definition) {
        var gr = this._getSourceQuery(definition)
        gr.setLimit(definition.max_records + 1)
        gr.query()

        var ids = []
        while (gr.next()) {
            ids.push(gr.getUniqueValue())
        }
        if (ids.length > definition.max_records) {
            throw new Error('The Condition matches more than ' + definition.max_records + ' records. Narrow it, or raise Max Records on the Publishing Definition.')
        }
        return ids
    },

    /**
     * A query for the records matching a definition's condition, not started yet.
     */
    _getSourceQuery: function (definition) {
        var gr = new GlideRecord(definition.source_table)
        if (!definition.source_table || !gr.isValid()) {
            throw new Error('The Publishing Definition has no valid Source Table.')
        }
        if (!definition.condition) {
            throw new Error('Set a Condition on the Publishing Definition. Without one, every record in the table would be published.')
        }
        // ServiceNow ignores the invalid parts of a query, which would match more records
        if (!gr.isEncodedQueryValid(definition.condition)) {
            throw new Error('The Condition on the Publishing Definition is not valid for its Source Table.')
        }
        gr.addEncodedQuery(definition.condition)
        return gr
    },

    _upsertPageLink: function (sourceTable, sourceSysId, pageId, definitionSysId, version) {
        var gr = new GlideRecord('x_2356682_conflu_0_page_link')
        gr.addQuery('source_table', sourceTable)
        gr.addQuery('source_id', sourceSysId)
        gr.addQuery('publishing_definition', definitionSysId)
        gr.query()
        if (gr.next()) {
            gr.setValue('confluence_page_id', pageId)
            gr.setValue('last_published', new GlideDateTime())
            gr.setValue('last_version', version)
            gr.update()
        } else {
            gr.initialize()
            gr.setValue('source_table', sourceTable)
            gr.setValue('source_id', sourceSysId)
            gr.setValue('confluence_page_id', pageId)
            gr.setValue('publishing_definition', definitionSysId)
            gr.setValue('last_published', new GlideDateTime())
            gr.setValue('last_version', version)
            gr.insert()
        }
    },

    /**
     * Save a new Publish Run, or replace the values of an existing one.
     */
    _savePublishRun: function (values, runGr) {
        var gr = runGr || new GlideRecord('x_2356682_conflu_0_publish_run')
        if (!runGr) {
            gr.initialize()
        }
        for (var field in values) {
            if (runGr || values[field]) {
                gr.setValue(field, values[field] || '')
            }
        }
        if (runGr) {
            gr.update()
        } else {
            gr.insert()
        }
    },

    _resolveTemplate: function (template, sourceGr) {
        if (!template || !sourceGr) {
            return template || ''
        }
        return template.replace(/\$\{([^}]+)\}/g, function (match, fieldName) {
            var trimmed = fieldName.trim()
            return sourceGr.getDisplayValue(trimmed) || sourceGr.getValue(trimmed) || ''
        })
    },

    type: 'ConfluencePublisher'
}
