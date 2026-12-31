(function (outputs, steps, params, stepResult, assertEqual) {
    var checks = 0
    function verify(assertion) {
        assertEqual(assertion)
        checks++
    }

    function check(name, values, expected) {
        var gr = new GlideRecord('x_2356682_conflu_0_publishing_definition')
        gr.initialize()
        gr.setValue('name', 'ATF limits')
        gr.setValue('source_table', 'x_2356682_conflu_0_publishing_definition')
        for (var field in values) {
            gr.setValue(field, values[field])
        }
        var id = gr.insert()
        var actual
        try {
            actual = String(new ConfluencePublisher().countRecords(id))
        } catch (e) {
            actual = e.message
        }
        verify({ name: name + ' (' + actual + ')', shouldbe: true, value: actual.indexOf(expected) > -1 })
    }
    check('no condition', {}, 'Set a Condition')
    check('empty condition from the condition builder', { condition: '^EQ' }, 'Set a Condition')
    check('invalid condition', { condition: 'no_such_field=1' }, 'is not valid')
    check('within the limit', { condition: 'name=ATF limits', max_records: 4 }, '4')
    check('over the limit', { condition: 'name=ATF limits', max_records: 4 }, 'more than 4 records')
    check('inactive definition', { condition: 'name=ATF limits', active: false }, 'is not active')
    stepResult.setOutputMessage(checks + ' checks passed')
})(outputs, steps, params, stepResult, assertEqual)
