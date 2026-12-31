import {
    BooleanColumn,
    ChoiceColumn,
    ConditionsColumn,
    ReferenceColumn,
    StringColumn,
    Table,
    TableNameColumn,
} from '@servicenow/sdk/core'

export const x_2356682_conflu_0_publishing_definition = Table({
    display: 'name',
    index: [
        {
            name: 'index',
            unique: false,
            element: 'connection_config',
        },
    ],
    label: 'Publishing Definition',
    name: 'x_2356682_conflu_0_publishing_definition',
    schema: {
        connection_config: ReferenceColumn({
            label: [
                {
                    hint: 'The Confluence connection to use for publishing — determines cloud ID, site URL, and default space key',
                },
            ],
            mandatory: true,
            maxLength: 32,
            referenceTable: 'x_2356682_conflu_0_connection_config',
        }),
        template_page_id: StringColumn({
            label: [
                {
                    hint: 'Optional Confluence page ID used as a structural template — placeholders in the template are replaced by matching content block output or source record field values',
                },
            ],
            maxLength: 40,
        }),
        name: StringColumn({
            label: [
                {
                    hint: 'A descriptive label to identify this publishing rule',
                },
            ],
            mandatory: true,
            maxLength: 100,
        }),
        target_space_key: StringColumn({
            label: [
                {
                    hint: 'Confluence space key where pages will be created (e.g. ENG, ITSM)',
                },
            ],
            mandatory: true,
            maxLength: 40,
        }),
        title_template: StringColumn({
            label: [
                {
                    hint: 'Template for page titles using ${field_name} placeholders from the source record',
                },
            ],
            mandatory: true,
            maxLength: 200,
        }),
        parent_page_id: StringColumn({
            label: [
                {
                    hint: 'Confluence page ID under which new pages will be nested as children',
                },
            ],
            maxLength: 40,
        }),
        mode: ChoiceColumn({
            default: 'upsert',
            choices: {
                create: {
                    label: 'Create',
                    sequence: 1,
                },
                upsert: {
                    label: 'Upsert',
                    sequence: 3,
                },
                update: {
                    label: 'Update',
                    sequence: 2,
                },
            },
            label: [
                {
                    hint: 'Create = always new page, Update = only existing, Upsert = create or update',
                },
            ],
            maxLength: 40,
        }),
        match_strategy: ChoiceColumn({
            default: 'by_title_in_space',
            choices: {
                by_title_in_space: {
                    label: 'By Title in Space',
                    sequence: 1,
                },
                by_stored_page_id: {
                    label: 'By Stored Page ID',
                    sequence: 2,
                },
            },
            label: [
                {
                    hint: 'How to find an existing Confluence page for updates',
                },
            ],
            maxLength: 40,
        }),
        active: BooleanColumn({
            default: true,
            label: [
                {
                    hint: 'When unchecked, this definition is disabled and will not publish',
                },
            ],
            maxLength: 40,
        }),
        condition: ConditionsColumn({
            dependent: 'source_table',
            label: [
                {
                    hint: 'Filter to control which source records are eligible for publishing',
                },
            ],
            maxLength: 4000,
        }),
        version_message_template: StringColumn({
            label: [
                {
                    hint: 'Comment added to Confluence page version history on each update',
                },
            ],
            maxLength: 200,
        }),
        source_table: TableNameColumn({
            label: [
                {
                    hint: 'The ServiceNow table whose records will be published to Confluence',
                },
            ],
            maxLength: 80,
        }),
    },
    dbObjectId: true,
})
