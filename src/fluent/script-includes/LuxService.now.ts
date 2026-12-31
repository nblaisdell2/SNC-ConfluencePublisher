import { ScriptInclude } from '@servicenow/sdk/core'

ScriptInclude({
    $id: Now.ID['lux_service'],
    name: 'LuxService',
    script: Now.include('./LuxService.server.js'),
    description: 'Data and actions for the Lux interface. Called by the Confluence Publisher Lux REST API.',
    apiName: 'x_2356682_conflu_0.LuxService',
    clientCallable: false,
    mobileCallable: false,
    active: true,
})
