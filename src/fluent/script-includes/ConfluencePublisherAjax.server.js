var ConfluencePublisherAjax = Class.create()
ConfluencePublisherAjax.prototype = Object.extendsObject(global.AbstractAjaxProcessor, {
    /**
     * @returns {string} JSON: { count } or { error }
     */
    countRecords: function () {
        if (!gs.hasRole('x_2356682_conflu_0.user')) {
            return JSON.stringify({ error: 'You do not have permission to publish.' })
        }
        try {
            return JSON.stringify({ count: new ConfluencePublisher().countRecords(this.getParameter('sysparm_definition')) })
        } catch (e) {
            return JSON.stringify({ error: e.message })
        }
    },

    type: 'ConfluencePublisherAjax'
})
