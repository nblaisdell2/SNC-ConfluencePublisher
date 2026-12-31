// Runs as a user with only the user role.
(function (outputs, steps, params, stepResult, assertEqual) {
    var canManage = { connection_config: false, publishing_definition: false, content_block: false, publish_run: false, page_link: false }
    for (var table in canManage) {
        var gr = new GlideRecord('x_2356682_conflu_0_' + table)
        assertEqual({ name: table + ' read', shouldbe: true, value: gr.canRead() })
        assertEqual({ name: table + ' create', shouldbe: canManage[table], value: gr.canCreate() })
        assertEqual({ name: table + ' write', shouldbe: canManage[table], value: gr.canWrite() })
    }
})(outputs, steps, params, stepResult, assertEqual)
