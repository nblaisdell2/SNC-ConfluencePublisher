import { UiAction } from '@servicenow/sdk/core'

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
    script: `var publisher = new ConfluencePublisher();
publisher.publish(current.getUniqueValue());
action.setRedirectURL(current);`,
    showUpdate: true,
    showInsert: true,
})
