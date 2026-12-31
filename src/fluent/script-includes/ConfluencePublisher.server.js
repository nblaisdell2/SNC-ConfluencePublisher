var ConfluencePublisher = Class.create()
ConfluencePublisher.prototype = {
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
     * Anything that stops publishing is shown to the user and saved as an error Publish Run.
     *
     * @param {string} definitionSysId - sys_id of the publishing definition
     * @param {object} [customAdf] - optional ADF document object for custom mode
     */
    publish: function (definitionSysId, customAdf) {
        var context
        var sourceRecords
        try {
            context = this._prepare(definitionSysId, customAdf)
            sourceRecords = this._getSourceRecords(context.definition)
        } catch (e) {
            gs.addErrorMessage(this._logSetupError(definitionSysId, '', '', e))
            return
        }

        if (sourceRecords.length === 0) {
            gs.addInfoMessage('No source records matched the condition. Nothing to publish.')
            return
        }

        var counts = { success: 0, skipped: 0, error: 0 }
        for (var i = 0; i < sourceRecords.length; i++) {
            counts[this._publishRecord(context, sourceRecords[i]).status]++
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
     * Publish one record. Used by the "Publish Record to Confluence" subflow.
     * Never throws: every failure is returned and saved as an error Publish Run.
     *
     * @param {string} definitionSysId - sys_id of the publishing definition
     * @param {string} sourceTable - table of the record to publish
     * @param {string} sourceSysId - sys_id of the record to publish
     * @returns {object} { status: 'success' | 'skipped' | 'error', page_id, page_url, error_message }
     */
    publishRecord: function (definitionSysId, sourceTable, sourceSysId) {
        var context
        var sourceGr
        try {
            context = this._prepare(definitionSysId)
            sourceGr = new GlideRecord(sourceTable)
            if (!sourceGr.get(sourceSysId)) {
                throw new Error('Source record not found: ' + sourceTable + '/' + sourceSysId)
            }
        } catch (e) {
            return this._result('error', '', '', this._logSetupError(definitionSysId, sourceTable, sourceSysId, e))
        }
        return this._publishRecord(context, sourceGr)
    },

    /**
     * Load everything that is shared by all records of a definition.
     * Throws an Error with a user-readable message if publishing cannot start.
     */
    _prepare: function (definitionSysId, customAdf) {
        var definition = this._getDefinition(definitionSysId)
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

    _result: function (status, pageId, pageUrl, errorMessage) {
        return { status: status, page_id: pageId, page_url: pageUrl, error_message: errorMessage }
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
     * Publish one loaded record and save the outcome as a Publish Run.
     * @returns {object} see publishRecord()
     */
    _publishRecord: function (context, sourceGr) {
        try {
            return this._sendPage(context, sourceGr)
        } catch (e) {
            var message = this._errorText(e)
            this._logPublishRun(context.definition.sys_id, sourceGr, '', 'error', 0, '', '', '', message)
            return this._result('error', '', '', message)
        }
    },

    _sendPage: function (context, sourceGr) {
        var definition = context.definition
        var cloudId = context.config.cloud_id
        var definitionSysId = definition.sys_id

        var title = this._resolveTemplate(definition.title_template, sourceGr)
        var operation = this._determineOperation(definition, sourceGr, context.spaceId, title, cloudId)
        if (operation.action === 'skip') {
            this._logPublishRun(definitionSysId, sourceGr, '', 'skipped', 0, '', '', '', 'Operation skipped based on mode/strategy')
            return this._result('skipped', '', '', '')
        }

        var adfBody = this._buildAdfBody(context.contentStrategy, definition, sourceGr, context.contentBuilder, context.templateAdf, context.customAdf)
        var response = operation.action === 'create'
            ? this._createPage(cloudId, context.spaceId, title, adfBody, definition.parent_page_id)
            : this._updatePage(cloudId, operation.pageId, title, adfBody, operation.version, definition.version_message_template, sourceGr)

        if (!this._isSuccess(response)) {
            var errorMessage = this._responseError(response)
            var requestPayload = operation.action === 'create'
                ? JSON.stringify({ spaceId: context.spaceId, title: title })
                : JSON.stringify({ pageId: operation.pageId, title: title })
            this._logPublishRun(definitionSysId, sourceGr, operation.action, 'error', response.statusCode, '', '', '', errorMessage, requestPayload)
            return this._result('error', '', '', errorMessage)
        }

        var page = JSON.parse(response.body)
        var pageId = page.id || ''
        var pageUrl = page._links && page._links.base ? page._links.base + page._links.webui : ''
        var version = page.version && page.version.number ? String(page.version.number) : '1'

        this._upsertPageLink(sourceGr.getTableName(), sourceGr.getUniqueValue(), pageId, definitionSysId, version)
        this._logPublishRun(definitionSysId, sourceGr, operation.action, 'success', response.statusCode, pageId, pageUrl, version, '')
        return this._result('success', pageId, pageUrl, '')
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

    _errorText: function (e) {
        return (e && e.message) || String(e)
    },

    _makeRequest: function (method, cloudId, path, body) {
        // Outside the try block: a credential problem stops publishing instead of looking like a failed request
        var token = this._getAccessToken(cloudId)
        try {
            var rm = new sn_ws.RESTMessageV2()
            rm.setEndpoint('https://api.atlassian.com/ex/confluence/' + cloudId + '/wiki' + path)
            rm.setHttpMethod(method)
            rm.setRequestHeader('Authorization', 'Bearer ' + token)
            rm.setRequestHeader('Content-Type', 'application/json')
            rm.setRequestHeader('Accept', 'application/json')

            if (body) {
                rm.setRequestBody(JSON.stringify(body))
            }

            var response = rm.execute()
            return {
                statusCode: response.getStatusCode(),
                body: response.getBody()
            }
        } catch (e) {
            gs.error('ConfluencePublisher._makeRequest: ' + method + ' ' + path + ' failed - ' + this._errorText(e))
            return {
                statusCode: 0,
                body: 'Exception: ' + this._errorText(e)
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
        if (!entityGr.get(this._getOAuthEntityId(cloudId))) {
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
        var token = statusCode === 200 && JSON.parse(response.getBody()).access_token
        if (!token) {
            throw new Error('Atlassian refused the OAuth credentials "' + entityGr.getValue('name') + '" (HTTP ' + statusCode + '). Check the Client ID and Client Secret.')
        }
        this._accessTokens[cloudId] = token
        return token
    },

    /**
     * The OAuth record for a site. Flow actions that call Confluence directly have not loaded a
     * Connection Config, so fall back to finding one by cloud ID.
     */
    _getOAuthEntityId: function (cloudId) {
        if (!this._oauthEntityIds[cloudId]) {
            var gr = new GlideRecord('x_2356682_conflu_0_connection_config')
            gr.addQuery('cloud_id', cloudId)
            gr.addNotNullQuery('oauth_entity')
            gr.setLimit(1)
            gr.query()
            if (!gr.next()) {
                throw new Error('No Connection Config with OAuth Credentials was found for this Confluence site.')
            }
            this._oauthEntityIds[cloudId] = gr.getValue('oauth_entity')
        }
        return this._oauthEntityIds[cloudId]
    },

    /**
     * Load an active publishing definition. Throws if it is missing or inactive.
     */
    _getDefinition: function (definitionSysId) {
        var gr = new GlideRecord('x_2356682_conflu_0_publishing_definition')
        if (!gr.get(definitionSysId)) {
            throw new Error('Publishing definition not found.')
        }
        if (gr.getValue('active') !== '1' && gr.getValue('active') !== 'true') {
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
            match_strategy: gr.getValue('match_strategy') || 'by_title_in_space',
            version_message_template: gr.getValue('version_message_template') || '',
            condition: gr.getValue('condition') || ''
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

    _getSourceRecords: function (definition) {
        var records = []
        var gr = new GlideRecord(definition.source_table)
        if (!definition.source_table || !gr.isValid()) {
            throw new Error('The Publishing Definition has no valid Source Table.')
        }
        if (definition.condition) {
            gr.addEncodedQuery(definition.condition)
        }
        gr.query()
        while (gr.next()) {
            var clone = new GlideRecord(definition.source_table)
            clone.get(gr.getUniqueValue())
            records.push(clone)
        }
        return records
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

    _logPublishRun: function (definitionSysId, sourceGr, operation, status, httpStatus, pageId, pageUrl, version, errorMessage, requestPayload) {
        this._insertPublishRun({
            publishing_definition: definitionSysId,
            source_table: sourceGr.getTableName(),
            source_id: sourceGr.getUniqueValue(),
            operation: operation,
            status: status,
            http_status: httpStatus,
            page_id: pageId,
            page_url: pageUrl,
            version: version,
            error_message: errorMessage,
            request_payload: requestPayload
        })
    },

    /**
     * Save a failure that happened before any record could be published.
     * @returns {string} the error message
     */
    _logSetupError: function (definitionSysId, sourceTable, sourceSysId, e) {
        var message = this._errorText(e)
        this._insertPublishRun({
            publishing_definition: definitionSysId,
            source_table: sourceTable,
            source_id: sourceSysId,
            status: 'error',
            error_message: message
        })
        return message
    },

    _insertPublishRun: function (values) {
        var gr = new GlideRecord('x_2356682_conflu_0_publish_run')
        gr.initialize()
        for (var field in values) {
            if (values[field]) {
                gr.setValue(field, values[field])
            }
        }
        gr.insert()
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
