import { Acl } from '@servicenow/sdk/core'
import { adminRole, userRole } from './roles.now'

// Publishing reads source records without checking the user's own access to them. Only the admin role
// can change what is published, so that users cannot publish records they are not allowed to see.

Acl({
    $id: Now.ID['acl_connection_config_read'],
    type: 'record',
    table: 'x_2356682_conflu_0_connection_config',
    operation: 'read',
    roles: [userRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_connection_config_create'],
    type: 'record',
    table: 'x_2356682_conflu_0_connection_config',
    operation: 'create',
    roles: [adminRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_connection_config_write'],
    type: 'record',
    table: 'x_2356682_conflu_0_connection_config',
    operation: 'write',
    roles: [adminRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_connection_config_delete'],
    type: 'record',
    table: 'x_2356682_conflu_0_connection_config',
    operation: 'delete',
    roles: [adminRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_publishing_definition_read'],
    type: 'record',
    table: 'x_2356682_conflu_0_publishing_definition',
    operation: 'read',
    roles: [userRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_publishing_definition_create'],
    type: 'record',
    table: 'x_2356682_conflu_0_publishing_definition',
    operation: 'create',
    roles: [adminRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_publishing_definition_write'],
    type: 'record',
    table: 'x_2356682_conflu_0_publishing_definition',
    operation: 'write',
    roles: [adminRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_publishing_definition_delete'],
    type: 'record',
    table: 'x_2356682_conflu_0_publishing_definition',
    operation: 'delete',
    roles: [adminRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_content_block_read'],
    type: 'record',
    table: 'x_2356682_conflu_0_content_block',
    operation: 'read',
    roles: [userRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_content_block_create'],
    type: 'record',
    table: 'x_2356682_conflu_0_content_block',
    operation: 'create',
    roles: [adminRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_content_block_write'],
    type: 'record',
    table: 'x_2356682_conflu_0_content_block',
    operation: 'write',
    roles: [adminRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_content_block_delete'],
    type: 'record',
    table: 'x_2356682_conflu_0_content_block',
    operation: 'delete',
    roles: [adminRole],
    adminOverrides: true,
})

// The app writes these two tables itself. Only platform administrators can change them by hand.

Acl({
    $id: Now.ID['acl_publish_run_read'],
    type: 'record',
    table: 'x_2356682_conflu_0_publish_run',
    operation: 'read',
    roles: [userRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_publish_run_create'],
    type: 'record',
    table: 'x_2356682_conflu_0_publish_run',
    operation: 'create',
    roles: ['admin'],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_publish_run_write'],
    type: 'record',
    table: 'x_2356682_conflu_0_publish_run',
    operation: 'write',
    roles: ['admin'],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_publish_run_delete'],
    type: 'record',
    table: 'x_2356682_conflu_0_publish_run',
    operation: 'delete',
    roles: [adminRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_page_link_read'],
    type: 'record',
    table: 'x_2356682_conflu_0_page_link',
    operation: 'read',
    roles: [userRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_page_link_create'],
    type: 'record',
    table: 'x_2356682_conflu_0_page_link',
    operation: 'create',
    roles: ['admin'],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_page_link_write'],
    type: 'record',
    table: 'x_2356682_conflu_0_page_link',
    operation: 'write',
    roles: ['admin'],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_page_link_delete'],
    type: 'record',
    table: 'x_2356682_conflu_0_page_link',
    operation: 'delete',
    roles: [adminRole],
    adminOverrides: true,
})

Acl({
    $id: Now.ID['acl_confluence_publisher_ajax'],
    type: 'client_callable_script_include',
    name: 'ConfluencePublisherAjax',
    operation: 'execute',
    roles: [userRole],
    adminOverrides: true,
})
