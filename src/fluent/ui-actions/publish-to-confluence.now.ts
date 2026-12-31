import { UiAction } from '@servicenow/sdk/core'
import { userRole } from '../security/roles.now'

UiAction({
    $id: Now.ID['5ebe8f216b518f8ab444431975a75ccb'],
    table: 'x_2356682_conflu_0_publishing_definition',
    name: 'Publish to Confluence',
    actionName: 'publish_to_confluence',
    form: {
        showButton: true,
        style: 'primary',
    },
    messages: [],
    condition: 'current.active == true',
    client: {
        isClient: true,
        isUi11Compatible: true,
        isUi16Compatible: true,
        onClick: 'confirmPublishToConfluence()',
    },
    script: Now.include('./publish-to-confluence.client.js'),
    roles: [userRole],
    showUpdate: true,
    showInsert: false,
})
