// Runs as a user with only the app admin role.
(function (outputs, steps, params, stepResult, assertEqual) {
    var checks = 0
    function verify(assertion) {
        assertEqual(assertion)
        checks++
    }

    var canManage = { connection_config: true, publishing_definition: true, content_block: true, publish_run: false, page_link: false }
    for (var table in canManage) {
        var gr = new GlideRecord('x_2356682_conflu_0_' + table)
        verify({ name: table + ' read', shouldbe: true, value: gr.canRead() })
        verify({ name: table + ' create', shouldbe: canManage[table], value: gr.canCreate() })
        verify({ name: table + ' write', shouldbe: canManage[table], value: gr.canWrite() })
    }
    stepResult.setOutputMessage(checks + ' checks passed')
})(outputs, steps, params, stepResult, assertEqual)
