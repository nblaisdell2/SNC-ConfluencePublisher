import { ScriptInclude } from '@servicenow/sdk/core'

ScriptInclude({
    $id: Now.ID['fd225583130c17ab8f7a5d9a044937ae'],
    name: 'ContentBuilder',
    script: Now.include('./ContentBuilder.server.js'),
    description:
        'Builds ADF page content using three strategies: (1) Template mode — fetches a Confluence template page and resolves ${placeholder} tokens with matching content block output or source record field values; (2) Content Blocks mode — assembles blocks sequentially into a full ADF document; (3) Provides buildBlockMap() for named block lookup used by template resolution. Supports block types: table, code, link, label, bullet_list, panel, status.',
    apiName: 'x_2356682_conflu_0.ContentBuilder',
    clientCallable: false,
    mobileCallable: false,
    active: true,
})
