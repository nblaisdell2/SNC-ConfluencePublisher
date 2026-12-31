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

UiPolicy({
    $id: Now.ID['show_heading_level'],
    table: 'x_2356682_conflu_0_content_block',
    shortDescription: 'Show heading level',
    conditions: 'type=heading',
    global: true,
    onLoad: true,
    reverseIfFalse: true,
    active: true,
    actions: [{ field: 'heading_level', visible: true }],
})

UiPolicy({
    $id: Now.ID['show_layout_type'],
    table: 'x_2356682_conflu_0_content_block',
    shortDescription: 'Show column layout',
    conditions: 'type=layout',
    global: true,
    onLoad: true,
    reverseIfFalse: true,
    active: true,
    actions: [{ field: 'layout_type', visible: true }],
})

UiPolicy({
    $id: Now.ID['show_use_formatting'],
    table: 'x_2356682_conflu_0_content_block',
    shortDescription: 'Show use formatting',
    conditions: 'typeINlabel,heading,bullet_list,numbered_list,panel',
    global: true,
    onLoad: true,
    reverseIfFalse: true,
    active: true,
    actions: [{ field: 'use_formatting', visible: true }],
})
