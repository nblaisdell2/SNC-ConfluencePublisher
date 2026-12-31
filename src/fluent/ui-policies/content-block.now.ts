import { UiPolicy } from '@servicenow/sdk/core'

UiPolicy({
    $id: Now.ID['show_panel_type'],
    table: 'x_2356682_conflu_0_content_block',
    shortDescription: 'Show panel type',
    conditions: 'type=panel',
    global: true,
    onLoad: true,
    reverseIfFalse: true,
    active: true,
    actions: [{ field: 'panel_type', visible: true }],
})

UiPolicy({
    $id: Now.ID['show_status_color'],
    table: 'x_2356682_conflu_0_content_block',
    shortDescription: 'Show status color',
    conditions: 'type=status',
    global: true,
    onLoad: true,
    reverseIfFalse: true,
    active: true,
    actions: [{ field: 'status_color', visible: true }],
})
