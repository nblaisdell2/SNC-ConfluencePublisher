(function execute(inputs, outputs) {
    var result = new x_2356682_conflu_0.ConfluencePublisher().publishRecord(inputs.publishing_definition, inputs.source_table, inputs.source_record_id)
    outputs.status = result.status
    outputs.page_id = result.page_id
    outputs.page_url = result.page_url
    outputs.error_message = result.error_message
})(inputs, outputs)
