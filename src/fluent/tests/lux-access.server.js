// Calls the service behind the Lux interface as the current user. The step's test sets who that is:
// a user with the user role, with the app admin role, or with neither.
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

    var isAdmin = gs.hasRole('x_2356682_conflu_0.admin')
    var isUser = gs.hasRole('x_2356682_conflu_0.user')

    var forUsers = ['getOverview', 'getDefinitions', 'getRuns', 'getProgress', 'getConnections']
    for (var u = 0; u < forUsers.length; u++) {
        verify({ name: forUsers[u], shouldbe: isUser ? 200 : 403, value: call(forUsers[u]).status })
    }

    // App admins get past the role check and are then told what is wrong with these empty requests
    var forAdmins = ['saveDefinition', 'duplicateDefinition', 'deleteDefinition', 'saveBlocks', 'testPublish', 'getPreview',
        'saveConnection', 'deleteConnection', 'testConnection', 'getSpaces']
    for (var a = 0; a < forAdmins.length; a++) {
        verify({ name: forAdmins[a] + ' refused for the role', shouldbe: !isAdmin, value: call(forAdmins[a]).status === 403 })
    }
    verify({ name: 'getCredentials', shouldbe: isAdmin ? 200 : 403, value: call('getCredentials').status })
    stepResult.setOutputMessage(checks + ' checks passed')
})(outputs, steps, params, stepResult, assertEqual)
