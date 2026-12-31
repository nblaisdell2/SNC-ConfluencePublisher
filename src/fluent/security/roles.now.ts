import { Role } from '@servicenow/sdk/core'

export const userRole = Role({
    name: 'x_2356682_conflu_0.user',
    description: 'Can view Confluence Publisher records and publish with existing Publishing Definitions.',
})

export const adminRole = Role({
    name: 'x_2356682_conflu_0.admin',
    description: 'Can also manage Connection Configs, Publishing Definitions and Content Blocks, which decide what is published and where.',
    containsRoles: [userRole],
})
