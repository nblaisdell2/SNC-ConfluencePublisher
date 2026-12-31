import { Test, TestSuite } from '@servicenow/sdk/core'
import '@servicenow/sdk/global'
import { adminRole, userRole } from '../security/roles.now'

// These check what the local tests in /test can only imitate: real queries and access rules.
// None of them contact Confluence.

const content = Test(
    {
        $id: Now.ID['atf_content'],
        name: 'Confluence Publisher: page content',
        description:
            'Creates a definition with panel, status and table blocks, then checks the built page for block order, colors, filtering and related fields, and that an invalid condition is refused.',
        active: true,
        failOnServerError: true,
    },
    (atf) => {
        atf.server.createUser({ $id: Now.ID['atf_content_user'], firstName: 'ATF', lastName: 'Confluence', roles: [adminRole] })
        atf.server.runServerSideScript({ $id: Now.ID['atf_content_script'], jasmineVersion: '3.1', script: Now.include('./build-content.server.js') })
    }
)

const limits = Test(
    {
        $id: Now.ID['atf_limits'],
        name: 'Confluence Publisher: publish limits',
        description:
            'Creates definitions with missing, invalid and too-broad conditions, then checks that counting their records is refused with the right message.',
        active: true,
        failOnServerError: true,
    },
    (atf) => {
        atf.server.createUser({ $id: Now.ID['atf_limits_user'], firstName: 'ATF', lastName: 'Confluence', roles: [adminRole] })
        atf.server.runServerSideScript({ $id: Now.ID['atf_limits_script'], jasmineVersion: '3.1', script: Now.include('./publish-limits.server.js') })
    }
)

const userAccess = Test(
    {
        $id: Now.ID['atf_user_access'],
        name: 'Confluence Publisher: user role access',
        description:
            'Creates a user with only the user role, then checks that they can read all five tables but not create or change records.',
        active: true,
        failOnServerError: true,
    },
    (atf) => {
        atf.server.createUser({ $id: Now.ID['atf_user_access_user'], firstName: 'ATF', lastName: 'Confluence', roles: [userRole] })
        atf.server.runServerSideScript({ $id: Now.ID['atf_user_access_script'], jasmineVersion: '3.1', script: Now.include('./user-access.server.js') })
    }
)

const adminAccess = Test(
    {
        $id: Now.ID['atf_admin_access'],
        name: 'Confluence Publisher: admin role access',
        description:
            'Creates a user with only the app admin role, then checks that they can manage definitions, blocks and connections but not change publish history.',
        active: true,
        failOnServerError: true,
    },
    (atf) => {
        atf.server.createUser({ $id: Now.ID['atf_admin_access_user'], firstName: 'ATF', lastName: 'Confluence', roles: [adminRole] })
        atf.server.runServerSideScript({ $id: Now.ID['atf_admin_access_script'], jasmineVersion: '3.1', script: Now.include('./admin-access.server.js') })
    }
)

const luxDefinition = Test(
    {
        $id: Now.ID['atf_lux_definition'],
        name: 'Confluence Publisher: Lux definition and design',
        description:
            'Creates, designs, previews, copies and deletes a definition through the service behind the Lux interface, with every new kind of block.',
        active: true,
        failOnServerError: true,
    },
    (atf) => {
        atf.server.createUser({ $id: Now.ID['atf_lux_definition_user'], firstName: 'ATF', lastName: 'Confluence', roles: [adminRole] })
        atf.server.runServerSideScript({ $id: Now.ID['atf_lux_definition_script'], jasmineVersion: '3.1', script: Now.include('./lux-definition.server.js') })
    }
)

const luxAdmin = Test(
    {
        $id: Now.ID['atf_lux_admin'],
        name: 'Confluence Publisher: Lux access for app admins',
        description:
            'Checks that the service behind the Lux interface accepts every action from an app admin.',
        active: true,
        failOnServerError: true,
    },
    (atf) => {
        atf.server.createUser({ $id: Now.ID['atf_lux_admin_user'], firstName: 'ATF', lastName: 'Confluence', roles: [adminRole] })
        atf.server.runServerSideScript({ $id: Now.ID['atf_lux_admin_script'], jasmineVersion: '3.1', script: Now.include('./lux-access.server.js') })
    }
)

const luxUser = Test(
    {
        $id: Now.ID['atf_lux_user'],
        name: 'Confluence Publisher: Lux access for users',
        description:
            'Checks that the service behind the Lux interface lets a user view and publish, but refuses every action of an app admin.',
        active: true,
        failOnServerError: true,
    },
    (atf) => {
        atf.server.createUser({ $id: Now.ID['atf_lux_user_user'], firstName: 'ATF', lastName: 'Confluence', roles: [userRole] })
        atf.server.runServerSideScript({ $id: Now.ID['atf_lux_user_script'], jasmineVersion: '3.1', script: Now.include('./lux-access.server.js') })
    }
)

const luxNobody = Test(
    {
        $id: Now.ID['atf_lux_nobody'],
        name: 'Confluence Publisher: Lux access without a role',
        description:
            'Checks that the service behind the Lux interface refuses everything for someone without an app role.',
        active: true,
        failOnServerError: true,
    },
    (atf) => {
        atf.server.createUser({ $id: Now.ID['atf_lux_nobody_user'], firstName: 'ATF', lastName: 'Confluence', roles: [] })
        atf.server.runServerSideScript({ $id: Now.ID['atf_lux_nobody_script'], jasmineVersion: '3.1', script: Now.include('./lux-access.server.js') })
    }
)

TestSuite({
    $id: Now.ID['atf_suite'],
    name: 'Confluence Publisher',
    description: 'All on-instance tests for Confluence Publisher.',
    active: true,
    tests: [content, limits, userAccess, adminAccess, luxDefinition, luxAdmin, luxUser, luxNobody],
})
