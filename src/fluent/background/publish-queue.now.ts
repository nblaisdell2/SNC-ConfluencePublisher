import { Record, ScheduledScript, ScriptAction } from '@servicenow/sdk/core'

// One job on the whole instance, handling one event at a time, so two jobs never publish the same record.
Record({
    $id: Now.ID['publish_event_queue'],
    table: 'sysevent_queue',
    data: {
        sys_class_name: 'sysevent_queue',
        queue: 'x_2356682_conflu_0.publishing',
        suffix: 'publishing',
        description: 'Publishes to Confluence in the background.',
        poll_interval: '1970-01-01 00:00:10',
        job_config: 'job_count',
        job_config_value: 1,
        provider: '44af4464431212108da9a574a9b8f2f5',
        automatic_processing: true,
        processing_order: 'sequential',
    },
})

Record({
    $id: Now.ID['publish_queued_event'],
    table: 'sysevent_register',
    data: {
        event_name: 'x_2356682_conflu_0.publish_queued',
        suffix: 'publish_queued',
        description: 'Queued Publish Runs are ready. Parm1 is the Publishing Definition.',
        table: 'x_2356682_conflu_0_publishing_definition',
        fired_by: 'Script Include: ConfluencePublisher',
        priority: 100,
        queue: 'x_2356682_conflu_0.publishing',
    },
})

ScriptAction({
    $id: Now.ID['publish_queued_action'],
    name: 'Publish queued records to Confluence',
    eventName: 'x_2356682_conflu_0.publish_queued',
    description: 'Publishes the queued Publish Runs of one Publishing Definition.',
    script: `new x_2356682_conflu_0.ConfluencePublisher().processQueue(String(event.parm1))`,
    active: true,
})

ScheduledScript({
    $id: Now.ID['resume_publish_queue'],
    name: 'Confluence Publisher: resume queued runs',
    frequency: 'periodically',
    executionInterval: { minutes: 5 },
    executionStart: '2026-01-01 00:00:00',
    script: `new x_2356682_conflu_0.ConfluencePublisher().resumeQueue()`,
    active: true,
})
