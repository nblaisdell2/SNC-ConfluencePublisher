import { DateTimeColumn, IntegerColumn, ReferenceColumn, StringColumn, Table } from '@servicenow/sdk/core'

export const x_2356682_conflu_0_page_link = Table({
    index: [
        {
            name: 'index',
            unique: false,
            element: 'publishing_definition',
        },
    ],
    label: 'Page Link',
    name: 'x_2356682_conflu_0_page_link',
    schema: {
        source_id: StringColumn({
            label: [
                {
                    hint: 'Sys_id of the ServiceNow record that was published',
                },
            ],
            maxLength: 32,
        }),
        last_published: DateTimeColumn({
            label: [
                {
                    hint: 'Timestamp of the most recent successful publish for this link',
                },
            ],
            maxLength: 40,
        }),
        last_version: IntegerColumn({
            label: [
                {
                    hint: 'Confluence page version number after the last successful update',
                },
            ],
            maxLength: 40,
        }),
        confluence_page_id: StringColumn({
            label: [
                {
                    hint: 'Numeric page ID returned by the Confluence API after creation',
                },
            ],
            maxLength: 40,
        }),
        source_table: StringColumn({
            label: [
                {
                    hint: 'ServiceNow table name of the published record',
                },
            ],
            maxLength: 80,
        }),
        publishing_definition: ReferenceColumn({
            label: [
                {
                    hint: 'Which publishing definition created this mapping',
                },
            ],
            maxLength: 32,
            referenceTable: 'x_2356682_conflu_0_publishing_definition',
        }),
    },
    dbObjectId: true,
})
