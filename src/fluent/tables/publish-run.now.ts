import { ChoiceColumn, IntegerColumn, ReferenceColumn, StringColumn, Table, UrlColumn } from '@servicenow/sdk/core'

export const x_2356682_conflu_0_publish_run = Table({
    index: [
        {
            name: 'index',
            unique: false,
            element: 'publishing_definition',
        },
    ],
    label: 'Publish Run',
    name: 'x_2356682_conflu_0_publish_run',
    schema: {
        error_message: StringColumn({
            label: [
                {
                    hint: 'Error details when status is Error — API response or exception text',
                },
            ],
            maxLength: 4000,
        }),
        source_table: StringColumn({
            label: [
                {
                    hint: 'Table name of the record being published',
                },
            ],
            maxLength: 80,
        }),
        source_id: StringColumn({
            label: [
                {
                    hint: 'Sys_id of the record being published',
                },
            ],
            maxLength: 32,
        }),
        http_status: IntegerColumn({
            label: [
                {
                    label: 'HTTP Status',
                    hint: 'HTTP response code from the Confluence API (e.g. 200, 401, 429)',
                },
            ],
            maxLength: 40,
        }),
        operation: ChoiceColumn({
            choices: {
                update: {
                    label: 'Update',
                    sequence: 2,
                },
                create: {
                    label: 'Create',
                    sequence: 1,
                },
            },
            label: [
                {
                    hint: 'Whether this run created a new page or updated an existing one',
                },
            ],
            maxLength: 40,
        }),
        version: IntegerColumn({
            label: [
                {
                    hint: 'Confluence page version number after this operation',
                },
            ],
            maxLength: 40,
        }),
        page_id: StringColumn({
            label: [
                {
                    hint: 'Confluence page ID that was created or updated',
                },
            ],
            maxLength: 40,
        }),
        request_payload: StringColumn({
            label: [
                {
                    hint: 'Full JSON body sent to the Confluence API (for debugging)',
                },
            ],
            maxLength: 65000,
        }),
        publishing_definition: ReferenceColumn({
            label: [
                {
                    hint: 'Which definition triggered this publish attempt',
                },
            ],
            maxLength: 32,
            referenceTable: 'x_2356682_conflu_0_publishing_definition',
        }),
        page_url: UrlColumn({
            label: [
                {
                    hint: 'Direct link to the Confluence page for quick verification',
                },
            ],
            maxLength: 1024,
        }),
        status: ChoiceColumn({
            choices: {
                success: {
                    label: 'Success',
                    sequence: 1,
                },
                retried: {
                    label: 'Retried',
                    sequence: 4,
                },
                skipped: {
                    label: 'Skipped',
                    sequence: 3,
                },
                error: {
                    label: 'Error',
                    sequence: 2,
                },
            },
            label: [
                {
                    hint: 'Outcome of this publish attempt',
                },
            ],
            mandatory: true,
            maxLength: 40,
        }),
    },
    dbObjectId: true,
})
