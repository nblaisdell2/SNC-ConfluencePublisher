// Creates, designs, copies and deletes a definition the way the Lux interface does. Runs as an app admin.
(function (outputs, steps, params, stepResult, assertEqual) {
    var checks = 0
    function verify(assertion) {
        assertEqual(assertion)
        checks++
    }
    function call(method, id, body) {
        var status = 200
        var result = new LuxService().handle(method,
            { pathParams: { id: id || '' }, queryParams: {}, body: { data: body || {} } },
            { setStatus: function (value) { status = value } })
        return { status: status, result: result }
    }

    var connectionGr = new GlideRecord('x_2356682_conflu_0_connection_config')
    connectionGr.initialize()
    connectionGr.setValue('name', 'ATF connection')
    var connectionId = String(connectionGr.insert())

    var values = {
        name: 'ATF Lux', connection_config: connectionId, source_table: 'x_2356682_conflu_0_publishing_definition',
        condition: 'name=ATF Lux', target_space_key: 'ATF', title_template: '${name}', mode: 'upsert',
        match_strategy: 'by_stored_page_id', max_records: '10', take_over_pages: false, active: false
    }
    var invalid = {}
    for (var field in values) {
        invalid[field] = values[field]
    }
    invalid.condition = 'no_such_field=1'
    verify({ name: 'an invalid condition is refused', shouldbe: 400, value: call('saveDefinition', '', invalid).status })

    var saved = call('saveDefinition', '', values)
    verify({ name: 'create', shouldbe: 200, value: saved.status })
    var id = saved.result.id

    var design = call('getBlocks', id).result
    var blocks = [
        { id: 'new-1', type: 'heading', name: 'Title', static_value: '${name}', heading_level: '3' },
        { id: 'new-2', type: 'layout', name: 'Columns', layout_type: 'wide_left' },
        { id: 'new-3', type: 'label', name: 'Left', static_value: '**bold**', use_formatting: true, parent_block: 'new-2', column_index: '0' },
        { id: 'new-4', type: 'expand', name: 'More', static_value: 'Details', parent_block: 'new-2', column_index: '1' },
        { id: 'new-5', type: 'numbered_list', name: 'Steps', static_value: 'one\ntwo', parent_block: 'new-4' },
        { id: 'new-6', type: 'divider', name: 'Line' }
    ]
    var written = call('saveBlocks', id, { blocks: blocks, version: design.version })
    verify({ name: 'save the design', shouldbe: 200, value: written.status })
    verify({ name: 'all blocks are saved', shouldbe: 6, value: written.result.blocks.length })
    verify({ name: 'an outdated design is refused', shouldbe: 409, value: call('saveBlocks', id, { blocks: [], version: design.version }).status })

    var preview = call('getPreview', '', { definition: id, record: id })
    verify({ name: 'preview', shouldbe: 200, value: preview.status })
    verify({ name: 'preview title', shouldbe: 'ATF Lux', value: preview.result.title })
    var content = preview.result.document.content
    verify({ name: 'order on the page', shouldbe: 'heading,layoutSection,rule', value: [content[0].type, content[1].type, content[2].type].join() })
    verify({ name: 'heading size', shouldbe: 3, value: content[0].attrs.level })
    var columns = content[1].content
    verify({ name: 'bold text', shouldbe: 'strong', value: columns[0].content[0].content[0].marks[0].type })
    verify({ name: 'section in a column', shouldbe: 'expand', value: columns[1].content[0].type })
    verify({ name: 'list in the section', shouldbe: 'orderedList', value: columns[1].content[0].content[0].type })

    var copy = call('duplicateDefinition', id, { name: 'ATF Lux copy' })
    verify({ name: 'duplicate', shouldbe: 200, value: copy.status })
    verify({ name: 'the copy has all blocks', shouldbe: 6, value: copy.result.blocks })
    verify({ name: 'the copy is inactive', shouldbe: false, value: copy.result.active })

    verify({ name: 'a connection in use is kept', shouldbe: true, value: call('deleteConnection', connectionId).status >= 400 })
    verify({ name: 'delete', shouldbe: 200, value: call('deleteDefinition', copy.result.id).status })
    var left = new GlideAggregate('x_2356682_conflu_0_content_block')
    left.addQuery('publishing_definition', copy.result.id)
    left.addAggregate('COUNT')
    left.query()
    verify({ name: 'its blocks are deleted too', shouldbe: 0, value: left.next() ? parseInt(left.getAggregate('COUNT'), 10) : 0 })
    stepResult.setOutputMessage(checks + ' checks passed')
})(outputs, steps, params, stepResult, assertEqual)
