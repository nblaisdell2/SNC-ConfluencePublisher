// Runs in the browser first, then on the server when the form is submitted.
function confirmPublishToConfluence() {
    if (g_form.modified) {
        g_form.addErrorMessage('Save your changes before publishing.')
        return false
    }
    var ga = new GlideAjax('x_2356682_conflu_0.ConfluencePublisherAjax')
    ga.addParam('sysparm_name', 'countRecords')
    ga.addParam('sysparm_definition', g_form.getUniqueValue())
    ga.getXMLAnswer(function (answer) {
        var result = answer ? JSON.parse(answer) : { error: 'Could not count the records to publish.' }
        if (result.error) {
            g_form.addErrorMessage(result.error)
        } else if (result.count === 0) {
            g_form.addInfoMessage('No records that you can see match the condition. Nothing to publish.')
        } else if (confirm('Publish ' + result.count + ' record(s) to Confluence?')) {
            gsftSubmit(null, g_form.getFormElement(), 'publish_to_confluence')
        }
    })
    return false
}

if (typeof window === 'undefined') {
    new ConfluencePublisher().publish(current.getUniqueValue())
    action.setRedirectURL(current)
}
