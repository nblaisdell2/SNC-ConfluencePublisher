import { ScriptInclude } from '@servicenow/sdk/core'

ScriptInclude({
    $id: Now.ID['confluence_publisher_ajax'],
    name: 'ConfluencePublisherAjax',
    script: Now.include('./ConfluencePublisherAjax.server.js'),
    description: 'Tells the Publish to Confluence button how many records would be published.',
    apiName: 'x_2356682_conflu_0.ConfluencePublisherAjax',
    clientCallable: true,
    mobileCallable: false,
    active: true,
})
