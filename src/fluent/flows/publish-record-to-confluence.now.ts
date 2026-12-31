import { Subflow, wfa } from '@servicenow/sdk/automation'
import { StringColumn } from '@servicenow/sdk/core'
import { publishRecord } from '../actions/publish-record.now'

export const publish_record_to_confluence = Subflow(
    {
        $id: Now.ID['fe3987e01beb648098a9aecb74ae57dc'],
        name: 'Publish Record to Confluence',
        internalName: 'publish_record_to_confluence',
        description:
            'Publishes a single record to Confluence using a Publishing Definition',
        runAs: 'system',
        masterSnapshot: 'ffa683e8b9ac41438890eeb30cdd8960',
        inputs: {
            source_record_id: StringColumn({
                label: 'Source Record ID',
                mandatory: true,
            }),
            source_table: StringColumn({
                label: 'Source Table',
                mandatory: true,
            }),
            publishing_definition: StringColumn({
                label: 'Publishing Definition',
                mandatory: true,
            }),
        },
        outputs: {
            page_id: StringColumn({
                label: 'Page ID',
            }),
            error_message: StringColumn({
                label: 'Error Message',
            }),
            page_url: StringColumn({
                label: 'Page URL',
            }),
            status: StringColumn({
                label: 'Status',
            }),
        },
    },
    (_params) => {
        const published = wfa.action(
            publishRecord,
            {
                $id: Now.ID['publish_record_call'],
                annotation: 'Create or update the Confluence page',
            },
            {
                publishing_definition: wfa.dataPill(_params.inputs.publishing_definition, 'string'),
                source_record_id: wfa.dataPill(_params.inputs.source_record_id, 'string'),
                source_table: wfa.dataPill(_params.inputs.source_table, 'string'),
            }
        )
        wfa.flowLogic.assignSubflowOutputs(
            {
                $id: Now.ID['583850d28d89e5c1c54b1bea94fa18d1'],
            },
            _params.outputs,
            {
                page_id: wfa.dataPill(published.page_id, 'string'),
                page_url: wfa.dataPill(published.page_url, 'string'),
                status: wfa.dataPill(published.status, 'string'),
                error_message: wfa.dataPill(published.error_message, 'string'),
            }
        )
    }
)
