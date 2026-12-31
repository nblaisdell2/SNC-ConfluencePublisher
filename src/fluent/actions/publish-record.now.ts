import { Action, actionStep, wfa } from '@servicenow/sdk/automation'
import { StringColumn } from '@servicenow/sdk/core'

export const publishRecord = Action(
    {
        $id: Now.ID['publish_record_action'],
        name: 'Publish Record',
        internalName: 'publish_record',
        description:
            'Publishes one record to Confluence using a Publishing Definition. Failures are returned in Status and Error Message and saved as a Publish Run.',
        inputs: {
            publishing_definition: StringColumn({ label: 'Publishing Definition', mandatory: true }),
            source_table: StringColumn({ label: 'Source Table', mandatory: true }),
            source_record_id: StringColumn({ label: 'Source Record ID', mandatory: true }),
        },
        outputs: {
            status: StringColumn({ label: 'Status' }),
            page_id: StringColumn({ label: 'Page ID' }),
            page_url: StringColumn({ label: 'Page URL', maxLength: 1024 }),
            error_message: StringColumn({ label: 'Error Message', maxLength: 4000 }),
        },
    },
    (params) => {
        const published = wfa.actionStep(
            actionStep.script,
            { $id: Now.ID['publish_record_step'], label: 'Publish record' },
            {
                required_run_time: 'instance',
                script: Now.include('./publish-record.server.js'),
                inputVariables: {
                    publishing_definition: {
                        label: 'Publishing Definition',
                        value: wfa.dataPill(params.inputs.publishing_definition, 'string'),
                    },
                    source_table: { label: 'Source Table', value: wfa.dataPill(params.inputs.source_table, 'string') },
                    source_record_id: {
                        label: 'Source Record ID',
                        value: wfa.dataPill(params.inputs.source_record_id, 'string'),
                    },
                },
                outputVariables: {
                    status: StringColumn({ label: 'Status' }),
                    page_id: StringColumn({ label: 'Page ID' }),
                    page_url: StringColumn({ label: 'Page URL', maxLength: 1024 }),
                    error_message: StringColumn({ label: 'Error Message', maxLength: 4000 }),
                },
            }
        )
        wfa.assignActionOutputs(params.outputs, {
            status: wfa.dataPill(published.status, 'string'),
            page_id: wfa.dataPill(published.page_id, 'string'),
            page_url: wfa.dataPill(published.page_url, 'string'),
            error_message: wfa.dataPill(published.error_message, 'string'),
        })
    }
)
