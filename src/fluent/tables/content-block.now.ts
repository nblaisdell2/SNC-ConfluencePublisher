import {
    BooleanColumn,
    ChoiceColumn,
    ConditionsColumn,
    FieldListColumn,
    IntegerColumn,
    ReferenceColumn,
    StringColumn,
    Table,
    TableNameColumn,
} from '@servicenow/sdk/core'

export const x_2356682_conflu_0_content_block = Table({
    display: 'name',
    index: [
        {
            name: 'index',
            unique: false,
            element: 'publishing_definition',
        },
    ],
    label: 'Content Block',
    name: 'x_2356682_conflu_0_content_block',
    schema: {
        columns: FieldListColumn({
            dependent: 'source_table',
            label: [
                {
                    hint: 'Fields to show for table-type blocks, in order. List blocks show the first field',
                },
            ],
            maxLength: 4000,
        }),
        column_labels: StringColumn({
            label: [
                {
                    hint: 'Custom display headers matching column order (e.g. Number,State)',
                },
            ],
            maxLength: 500,
        }),
        condition: ConditionsColumn({
            dependent: 'source_table',
            label: [
                {
                    hint: 'Filter for the records shown by table and list blocks. ${field} is replaced with a value from the record being published',
                },
            ],
            maxLength: 4000,
        }),
        max_rows: IntegerColumn({
            default: '50',
            label: [
                {
                    hint: 'Maximum number of rows to include in a table-type block',
                },
            ],
            maxLength: 40,
        }),
        type: ChoiceColumn({
            attributes: {
                edge_encryption_enabled: true,
            },
            default: 'label',
            choices: {
                label: {
                    label: 'Label',
                    sequence: 4,
                },
                link: {
                    label: 'Link',
                    sequence: 3,
                },
                status: {
                    label: 'Status',
                    sequence: 7,
                },
                code: {
                    label: 'Code',
                    sequence: 2,
                },
                panel: {
                    label: 'Panel',
                    sequence: 6,
                },
                bullet_list: {
                    label: 'Bullet List',
                    sequence: 5,
                },
                table: {
                    label: 'Table',
                    sequence: 1,
                },
                heading: {
                    label: 'Heading',
                    sequence: 8,
                },
                divider: {
                    label: 'Divider',
                    sequence: 9,
                },
                numbered_list: {
                    label: 'Numbered List',
                    sequence: 10,
                },
                expand: {
                    label: 'Expandable Section',
                    sequence: 11,
                },
                layout: {
                    label: 'Columns',
                    sequence: 12,
                },
            },
            dropdown: 'dropdown_without_none',
            label: [
                {
                    hint: 'What this block looks like on the Confluence page',
                },
            ],
            mandatory: true,
            maxLength: 40,
        }),
        publishing_definition: ReferenceColumn({
            label: [
                {
                    hint: 'The parent definition this block belongs to',
                },
            ],
            maxLength: 32,
            referenceTable: 'x_2356682_conflu_0_publishing_definition',
        }),
        source_table: TableNameColumn({
            label: [
                {
                    hint: 'Table to query data from for this block (can differ from definition)',
                },
            ],
            maxLength: 80,
        }),
        name: StringColumn({
            label: [
                {
                    hint: 'A descriptive label to identify this content block',
                },
            ],
            mandatory: true,
            maxLength: 100,
        }),
        order: IntegerColumn({
            default: 100,
            label: [
                {
                    label: 'Order',
                    hint: 'Blocks appear on the page from the lowest number to the highest',
                },
            ],
        }),
        panel_type: ChoiceColumn({
            default: 'info',
            dropdown: 'dropdown_without_none',
            choices: {
                info: {
                    label: 'Info',
                    sequence: 1,
                },
                note: {
                    label: 'Note',
                    sequence: 2,
                },
                success: {
                    label: 'Success',
                    sequence: 3,
                },
                warning: {
                    label: 'Warning',
                    sequence: 4,
                },
                error: {
                    label: 'Error',
                    sequence: 5,
                },
            },
            label: [
                {
                    label: 'Panel Type',
                    hint: 'Color and icon of a panel block',
                },
            ],
            maxLength: 40,
        }),
        status_color: ChoiceColumn({
            default: 'neutral',
            dropdown: 'dropdown_without_none',
            choices: {
                neutral: {
                    label: 'Neutral',
                    sequence: 1,
                },
                blue: {
                    label: 'Blue',
                    sequence: 2,
                },
                green: {
                    label: 'Green',
                    sequence: 3,
                },
                yellow: {
                    label: 'Yellow',
                    sequence: 4,
                },
                red: {
                    label: 'Red',
                    sequence: 5,
                },
                purple: {
                    label: 'Purple',
                    sequence: 6,
                },
            },
            label: [
                {
                    label: 'Status Color',
                    hint: 'Color of a status block',
                },
            ],
            maxLength: 40,
        }),
        static_value: StringColumn({
            label: [
                {
                    hint: 'Fixed text, list items (one per line), link ("text|url"), status, or the title of an expandable section',
                },
            ],
            maxLength: 4000,
        }),
        use_formatting: BooleanColumn({
            default: false,
            label: [
                {
                    label: 'Use Formatting',
                    hint: 'Turns **bold**, *italic* and [text](https://address) in the Static Value into formatted text',
                },
            ],
        }),
        heading_level: IntegerColumn({
            default: 2,
            label: [
                {
                    label: 'Heading Level',
                    hint: '1 is the largest heading and 6 the smallest',
                },
            ],
        }),
        layout_type: ChoiceColumn({
            default: 'two_equal',
            dropdown: 'dropdown_without_none',
            choices: {
                two_equal: {
                    label: 'Two equal columns',
                    sequence: 1,
                },
                wide_left: {
                    label: 'Two columns, wide left',
                    sequence: 2,
                },
                wide_right: {
                    label: 'Two columns, wide right',
                    sequence: 3,
                },
                three_equal: {
                    label: 'Three equal columns',
                    sequence: 4,
                },
            },
            label: [
                {
                    label: 'Column Layout',
                    hint: 'Number and width of the columns in a Columns block',
                },
            ],
            maxLength: 40,
        }),
        parent_block: ReferenceColumn({
            label: [
                {
                    label: 'Parent Block',
                    hint: 'The Columns or Expandable Section block that contains this block. Leave empty to put it directly on the page',
                },
            ],
            maxLength: 32,
            referenceTable: 'x_2356682_conflu_0_content_block',
        }),
        column_index: IntegerColumn({
            default: 0,
            label: [
                {
                    label: 'Column',
                    hint: 'Which column of the parent Columns block contains this block. 0 is the first',
                },
            ],
        }),
        code_source_field: StringColumn({
            label: [
                {
                    hint: 'Field name on the source record containing code to display',
                },
            ],
            maxLength: 80,
        }),
        code_language: ChoiceColumn({
            choices: {
                yaml: {
                    label: 'YAML',
                    sequence: 8,
                },
                tsx: {
                    label: 'TSX',
                    sequence: 4,
                },
                cpp: {
                    label: 'C++',
                    sequence: 16,
                },
                nginx: {
                    label: 'Nginx',
                    sequence: 32,
                },
                groovy: {
                    label: 'Groovy',
                    sequence: 46,
                },
                wasm: {
                    label: 'WebAssembly',
                    sequence: 61,
                },
                scss: {
                    label: 'SCSS',
                    sequence: 12,
                },
                'shell-session': {
                    label: 'Shell Session',
                    sequence: 28,
                },
                mermaid: {
                    label: 'Mermaid',
                    sequence: 44,
                },
                'plant-uml': {
                    label: 'PlantUML',
                    sequence: 57,
                },
                swift: {
                    label: 'Swift',
                    sequence: 24,
                },
                makefile: {
                    label: 'Makefile',
                    sequence: 40,
                },
                vbnet: {
                    label: 'VB.NET',
                    sequence: 54,
                },
                php: {
                    label: 'PHP',
                    sequence: 20,
                },
                diff: {
                    label: 'Diff',
                    sequence: 36,
                },
                haskell: {
                    label: 'Haskell',
                    sequence: 50,
                },
                xml: {
                    label: 'XML',
                    sequence: 7,
                },
                jsx: {
                    label: 'JSX',
                    sequence: 3,
                },
                css: {
                    label: 'CSS',
                    sequence: 11,
                },
                kotlin: {
                    label: 'Kotlin',
                    sequence: 23,
                },
                properties: {
                    label: 'Properties',
                    sequence: 39,
                },
                matlab: {
                    label: 'MATLAB',
                    sequence: 53,
                },
                ruby: {
                    label: 'Ruby',
                    sequence: 19,
                },
                markdown: {
                    label: 'Markdown',
                    sequence: 35,
                },
                erlang: {
                    label: 'Erlang',
                    sequence: 49,
                },
                csharp: {
                    label: 'C#',
                    sequence: 15,
                },
                docker: {
                    label: 'Docker',
                    sequence: 31,
                },
                solidity: {
                    label: 'Solidity',
                    sequence: 60,
                },
                bash: {
                    label: 'Bash',
                    sequence: 27,
                },
                log: {
                    label: 'Log',
                    sequence: 43,
                },
                objectivec: {
                    label: 'Objective-C',
                    sequence: 56,
                },
                'html/markup': {
                    label: 'HTML / Markup',
                    sequence: 10,
                },
                json5: {
                    label: 'JSON5',
                    sequence: 6,
                },
                typescript: {
                    label: 'TypeScript',
                    sequence: 2,
                },
                java: {
                    label: 'Java',
                    sequence: 14,
                },
                batch: {
                    label: 'Batch',
                    sequence: 30,
                },
                gradle: {
                    label: 'Gradle',
                    sequence: 59,
                },
                perl: {
                    label: 'Perl',
                    sequence: 26,
                },
                http: {
                    label: 'HTTP',
                    sequence: 42,
                },
                'visual-basic': {
                    label: 'Visual Basic',
                    sequence: 55,
                },
                rust: {
                    label: 'Rust',
                    sequence: 22,
                },
                toml: {
                    label: 'TOML',
                    sequence: 38,
                },
                r: {
                    label: 'R',
                    sequence: 52,
                },
                python: {
                    label: 'Python',
                    sequence: 18,
                },
                graphql: {
                    label: 'GraphQL',
                    sequence: 34,
                },
                elixir: {
                    label: 'Elixir',
                    sequence: 48,
                },
                json: {
                    label: 'JSON',
                    sequence: 5,
                },
                javascript: {
                    label: 'JavaScript',
                    sequence: 1,
                },
                sql: {
                    label: 'SQL',
                    sequence: 9,
                },
                go: {
                    label: 'Go',
                    sequence: 21,
                },
                ini: {
                    label: 'INI',
                    sequence: 37,
                },
                lua: {
                    label: 'Lua',
                    sequence: 51,
                },
                c: {
                    label: 'C',
                    sequence: 17,
                },
                apacheconf: {
                    label: 'Apache Conf',
                    sequence: 33,
                },
                dart: {
                    label: 'Dart',
                    sequence: 47,
                },
                text: {
                    label: 'Text',
                    sequence: 62,
                },
                less: {
                    label: 'Less',
                    sequence: 13,
                },
                powershell: {
                    label: 'PowerShell',
                    sequence: 29,
                },
                plsql: {
                    label: 'PL/SQL',
                    sequence: 45,
                },
                'hcl (Terraform)': {
                    label: 'HCL (Terraform)',
                    sequence: 58,
                },
                scala: {
                    label: 'Scala',
                    sequence: 25,
                },
                regex: {
                    label: 'Regex',
                    sequence: 41,
                },
            },
            dropdown: 'dropdown_with_none',
            label: [
                {
                    hint: 'ADF-compliant syntax highlighting language for code snippet blocks in Confluence',
                },
            ],
            maxLength: 40,
        }),
    },
    dbObjectId: true,
})
