import { ReferenceColumn, StringColumn, Table, UrlColumn } from '@servicenow/sdk/core'

export const x_2356682_conflu_0_connection_config = Table({
    display: 'name',
    label: 'Connection Config',
    name: 'x_2356682_conflu_0_connection_config',
    schema: {
        site_url: UrlColumn({
            label: [
                {
                    hint: 'Confluence Cloud site URL (e.g. https://acme.atlassian.net)',
                },
            ],
            mandatory: true,
            maxLength: 1024,
        }),
        name: StringColumn({
            label: [
                {
                    hint: 'A descriptive name to identify this Confluence connection (e.g. Production, Sandbox)',
                },
            ],
            mandatory: true,
            maxLength: 100,
        }),
        default_space_key: StringColumn({
            label: [
                {
                    hint: 'Fallback space key used to pre-populate Publishing Definitions linked to this connection',
                },
            ],
            maxLength: 40,
        }),
        cloud_id: StringColumn({
            label: [
                {
                    hint: 'Atlassian Cloud ID (UUID) used for API routing — retrieved from Atlassian',
                },
            ],
            maxLength: 100,
        }),
        oauth_entity: ReferenceColumn({
            label: [
                {
                    label: 'OAuth Credentials',
                    hint: 'OAuth application registry record holding the Atlassian Client ID and Client Secret',
                },
            ],
            mandatory: true,
            referenceTable: 'oauth_entity',
        }),
    },
    dbObjectId: true,
})
