import { ScriptInclude } from '@servicenow/sdk/core'

ScriptInclude({
    $id: Now.ID['8e3dc5403ea61e9aa9884c504699ea3f'],
    name: 'ConfluencePublisher',
    script: Now.include('./ConfluencePublisher.server.js'),
    description:
        'Main orchestrator for publishing ServiceNow records to Confluence Cloud. Supports three content strategies: (1) Template mode — fetches a Confluence template page and resolves ${placeholder} tokens with content block output or record field values; (2) Content Blocks mode — assembles blocks sequentially into a full page; (3) Custom ADF mode — accepts a programmatic ADF document for direct publishing. Routes via publish(definitionSysId, [customAdf]).',
    apiName: 'x_2356682_conflu_0.ConfluencePublisher',
    clientCallable: false,
    mobileCallable: false,
    active: true,
})
