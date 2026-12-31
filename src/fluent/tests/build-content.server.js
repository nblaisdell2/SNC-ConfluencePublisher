// Builds a page from real records. The Publishing Definition is also the record being published.
(function (outputs, steps, params, stepResult, assertEqual) {
    var checks = 0
    function verify(assertion) {
        assertEqual(assertion)
        checks++
    }

    var definitionGr = new GlideRecord('x_2356682_conflu_0_publishing_definition')
    definitionGr.initialize()
    definitionGr.setValue('name', 'ATF content')
    var definitionId = definitionGr.insert()
    definitionGr.get(definitionId)

    function addBlock(values) {
        var gr = new GlideRecord('x_2356682_conflu_0_content_block')
        gr.initialize()
        gr.setValue('publishing_definition', definitionId)
        for (var field in values) {
            gr.setValue(field, values[field])
        }
        return gr.insert()
    }
    addBlock({
        name: 'Third', type: 'table', order: 30, source_table: 'x_2356682_conflu_0_content_block',
        columns: 'name,publishing_definition.name', condition: 'publishing_definition=${sys_id}^type=panel'
    })
    addBlock({ name: 'First', type: 'panel', order: 10, static_value: '${name}', panel_type: 'warning' })
    addBlock({ name: 'Second', type: 'status', order: 20, static_value: 'Done', status_color: 'green' })

    var content = new ContentBuilder().buildDocument(definitionId, definitionGr).content
    verify({ name: 'blocks follow Order', shouldbe: 'panel,paragraph,table', value: [content[0].type, content[1].type, content[2].type].join() })
    verify({ name: 'panel type', shouldbe: 'warning', value: content[0].attrs.panelType })
    verify({ name: 'placeholder', shouldbe: 'ATF content', value: content[0].content[0].content[0].text })
    verify({ name: 'status color', shouldbe: 'green', value: content[1].content[0].attrs.color })
    verify({ name: 'table rows: header and one match', shouldbe: 2, value: content[2].content.length })
    verify({ name: 'related column', shouldbe: 'ATF content', value: content[2].content[1].content[1].content[0].content[0].text })

    addBlock({ name: 'Broken', type: 'table', order: 40, source_table: 'x_2356682_conflu_0_content_block', columns: 'name', condition: 'no_such_field=1' })
    var message = ''
    try {
        new ContentBuilder().buildDocument(definitionId, definitionGr)
    } catch (e) {
        message = e.message
    }
    verify({ name: 'invalid condition is refused', shouldbe: true, value: message.indexOf('"Broken" is not valid') > -1 })
    stepResult.setOutputMessage(checks + ' checks passed')
})(outputs, steps, params, stepResult, assertEqual)
