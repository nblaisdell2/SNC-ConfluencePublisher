var ContentBuilder = Class.create();
ContentBuilder.prototype = {
    // Column widths in percent
    LAYOUTS: {
        two_equal: [50, 50],
        wide_left: [66.66, 33.33],
        wide_right: [33.33, 66.66],
        three_equal: [33.33, 33.33, 33.33]
    },

    /**
     * @param {object} [options]
     * @param {boolean} [options.readChecked] - leave out records and fields the current user cannot
     *     read, and count them in this.hidden. Used for previews. Publishing does not check access.
     */
    initialize: function(options) {
        this.readChecked = Boolean(options && options.readChecked);
        this.hidden = 0;
    },

    /**
     * Build the full ADF document for a publishing definition and source record.
     * Used in "Content Blocks Only" mode — assembles all blocks sequentially.
     * @param {string} definitionSysId - sys_id of the publishing definition
     * @param {GlideRecord} sourceRecord - the source GlideRecord to resolve dynamic content
     * @param {Array} [draftBlocks] - unsaved blocks to use instead of the saved ones, in page order.
     *     Same fields as the table, plus sys_id
     * @returns {object} The assembled ADF document
     */
    buildDocument: function(definitionSysId, sourceRecord, draftBlocks) {
        var contentNodes = [];
        var blocks = this._getContentBlocks(definitionSysId, draftBlocks);

        for (var i = 0; i < blocks.length; i++) {
            var block = blocks[i];
            var nodes = this._buildBlockNodes(block, sourceRecord);
            for (var n = 0; n < nodes.length; n++) {
                contentNodes.push(nodes[n]);
            }
        }

        return {
            type: 'doc',
            version: 1,
            content: contentNodes
        };
    },

    /**
     * Build a map of content block names to their generated ADF nodes.
     * Used in "Template" mode — each block's output replaces the matching
     * placeholder in the template.
     * @param {string} definitionSysId
     * @param {GlideRecord} sourceRecord
     * @param {Array} [draftBlocks] - see buildDocument()
     * @returns {object} Map of { blockName: [adfNodes] }
     */
    buildBlockMap: function(definitionSysId, sourceRecord, draftBlocks) {
        var blockMap = {};
        var blocks = this._getContentBlocks(definitionSysId, draftBlocks);

        for (var i = 0; i < blocks.length; i++) {
            var block = blocks[i];
            var name = block.name;
            if (name) {
                blockMap[name] = this._buildBlockNodes(block, sourceRecord);
            }
        }

        return blockMap;
    },

    /**
     * Resolve a template ADF document by replacing ${placeholder} tokens.
     *
     * Resolution priority:
     *   1. If a content block's name matches the placeholder, replace the
     *      enclosing paragraph/node with that block's full ADF output.
     *   2. Otherwise, resolve the placeholder as a source record field value
     *      (display value preferred, falls back to raw value).
     *
     * @param {object} templateAdf - parsed ADF document from the template page
     * @param {object} blockMap - map of { blockName: [adfNodes] } from buildBlockMap()
     * @param {GlideRecord} sourceRecord - source record for field value resolution
     * @returns {object} The resolved ADF document ready for publishing
     */
    resolveTemplateDocument: function(templateAdf, blockMap, sourceRecord) {
        if (!templateAdf || templateAdf.type !== 'doc') {
            return { type: 'doc', version: 1, content: [] };
        }

        var resolvedContent = this._resolveNodes(templateAdf.content || [], blockMap, sourceRecord);

        return {
            type: 'doc',
            version: 1,
            content: resolvedContent
        };
    },

    /**
     * Recursively resolve an array of ADF nodes.
     * Top-level nodes containing a block placeholder are expanded;
     * text-only placeholders are resolved inline.
     */
    _resolveNodes: function(nodes, blockMap, sourceRecord) {
        var resolved = [];

        for (var i = 0; i < nodes.length; i++) {
            var node = nodes[i];
            var blockExpansion = this._tryBlockExpansion(node, blockMap, sourceRecord);

            if (blockExpansion !== null) {
                // The node contained a block-level placeholder — expand it
                for (var b = 0; b < blockExpansion.length; b++) {
                    resolved.push(blockExpansion[b]);
                }
            } else {
                // No block-level expansion — resolve inline placeholders
                resolved.push(this._resolveInlineNode(node, blockMap, sourceRecord));
            }
        }

        return resolved;
    },

    /**
     * Check if a node contains a block-level placeholder (a placeholder whose
     * name matches a content block). If so, return the block's ADF nodes.
     * Returns null if no block-level expansion applies.
     *
     * A block-level placeholder is one where:
     * - The node is a paragraph (or heading) containing text with ${blockName}
     * - The blockName exists in the blockMap
     * - The placeholder is the ONLY meaningful content in that paragraph
     *   (i.e., the paragraph is essentially just the placeholder, possibly
     *   with surrounding whitespace)
     */
    _tryBlockExpansion: function(node, blockMap, sourceRecord) {
        if (!node || !node.content) {
            return null;
        }

        // Only expand block-level for paragraphs and headings
        if (node.type !== 'paragraph' && node.type !== 'heading') {
            return null;
        }

        // Collect all text in this node to check for a standalone block placeholder
        var fullText = this._extractText(node);
        var placeholders = this._findPlaceholders(fullText);

        // Check if any placeholder matches a block name
        for (var p = 0; p < placeholders.length; p++) {
            var name = placeholders[p];
            if (blockMap[name]) {
                // Check if this is a "standalone" placeholder paragraph
                // A paragraph with ONLY block placeholders (and simple field
                // placeholders or text around them) gets fully replaced
                // by the block output.
                //
                // If the paragraph has mixed content (block placeholder + other
                // significant text that ISN'T just another placeholder), we
                // still expand the block but preserve surrounding text.
                var trimmed = fullText.replace(/\$\{[^}]+\}/g, '').trim();
                if (trimmed === '' || trimmed.replace(/[\s\-:,]/g, '') === '') {
                    // Paragraph is essentially just placeholders — full expansion
                    var expandedNodes = [];
                    for (var pp = 0; pp < placeholders.length; pp++) {
                        var pName = placeholders[pp];
                        if (blockMap[pName]) {
                            var blockNodes = blockMap[pName];
                            for (var bn = 0; bn < blockNodes.length; bn++) {
                                expandedNodes.push(blockNodes[bn]);
                            }
                        } else {
                            // Non-block placeholder — resolve as field value paragraph
                            var fieldVal = this._resolveFieldValue(pName, sourceRecord);
                            expandedNodes.push(this._paragraph(fieldVal));
                        }
                    }
                    return expandedNodes;
                }
            }
        }

        return null;
    },

    /**
     * Resolve inline placeholders within a node (deep clone with text replacement).
     * Block-level nodes that weren't expanded get their text placeholders
     * resolved as field values.
     */
    _resolveInlineNode: function(node, blockMap, sourceRecord) {
        if (!node) {
            return node;
        }

        // Text leaf node — resolve field placeholders
        if (node.type === 'text') {
            var resolvedText = this._resolveTemplatePlaceholders(node.text || '', blockMap, sourceRecord);
            var clone = { type: 'text', text: resolvedText };
            if (node.marks) {
                clone.marks = node.marks;
            }
            return clone;
        }

        // Recursive: node has children
        var resolved = { type: node.type };

        // Copy attributes
        if (node.attrs) {
            resolved.attrs = node.attrs;
        }
        if (node.marks) {
            resolved.marks = node.marks;
        }

        // Recursively resolve child content
        if (node.content && node.content.length > 0) {
            resolved.content = [];
            for (var i = 0; i < node.content.length; i++) {
                var child = this._resolveInlineNode(node.content[i], blockMap, sourceRecord);
                // Confluence rejects empty text nodes
                if (child.type !== 'text' || child.text) {
                    resolved.content.push(child);
                }
            }
        }

        return resolved;
    },

    /**
     * Replace ${placeholder} patterns in a text string.
     * If the placeholder matches a block name AND the block produces a single
     * text-compatible output, inline it. Otherwise resolve as a field value.
     */
    _resolveTemplatePlaceholders: function(text, blockMap, sourceRecord) {
        var self = this;
        return text.replace(/\$\{([^}]+)\}/g, function(match, placeholder) {
            var trimmed = placeholder.trim();

            // Check if it's a block that produces simple text output
            if (blockMap[trimmed]) {
                var blockNodes = blockMap[trimmed];
                // If block is a single paragraph with a single text node, inline it
                if (blockNodes.length === 1 && blockNodes[0].type === 'paragraph' &&
                    blockNodes[0].content && blockNodes[0].content.length === 1 &&
                    blockNodes[0].content[0].type === 'text') {
                    return blockNodes[0].content[0].text;
                }
                // Complex block — can't inline in text, use display representation
                return '[Block: ' + trimmed + ']';
            }

            // Resolve as record field value
            return self._resolveFieldValue(trimmed, sourceRecord);
        });
    },

    /**
     * Get a field's display value or raw value from the source record.
     */
    _resolveFieldValue: function(fieldName, sourceRecord) {
        if (!sourceRecord) {
            return '';
        }
        if (!this._canRead(sourceRecord, fieldName)) {
            return '';
        }
        return sourceRecord.getDisplayValue(fieldName) || sourceRecord.getValue(fieldName) || '';
    },

    /**
     * Whether getElement() found the field. Do not test the element itself: in ServiceNow the element of
     * a field that is false or 0 counts as false in a condition. For an unknown field it can give an object
     * that is not null but has none of the functions of an element.
     */
    _exists: function(element) {
        return element !== null && element !== undefined && typeof element.canRead !== 'undefined';
    },

    _canRead: function(gr, fieldName) {
        if (!this.readChecked) {
            return true;
        }
        var element = gr.getElement(fieldName);
        if (!this._exists(element)) {
            return false;
        }
        if (!element.canRead()) {
            this.hidden++;
            return false;
        }
        return true;
    },

    /**
     * Extract all text content from a node (flattened).
     */
    _extractText: function(node) {
        if (!node) {
            return '';
        }
        if (node.type === 'text') {
            return node.text || '';
        }
        var text = '';
        if (node.content) {
            for (var i = 0; i < node.content.length; i++) {
                text += this._extractText(node.content[i]);
            }
        }
        return text;
    },

    /**
     * Find all ${placeholder} names in a text string.
     */
    _findPlaceholders: function(text) {
        var placeholders = [];
        var regex = /\$\{([^}]+)\}/g;
        var match;
        while ((match = regex.exec(text)) !== null) {
            placeholders.push(match[1].trim());
        }
        return placeholders;
    },

    // =====================================================================
    // Content Block Assembly (unchanged core logic)
    // =====================================================================

    /**
     * The blocks that sit directly on the page, by Order and then by creation. Blocks inside a Columns
     * or Expandable Section block are in its "children".
     * @param {string} definitionSysId
     * @param {Array} [draftBlocks] - see buildDocument()
     * @returns {Array} array of block objects
     */
    _getContentBlocks: function(definitionSysId, draftBlocks) {
        var blocks = [];
        if (draftBlocks) {
            for (var d = 0; d < draftBlocks.length; d++) {
                blocks.push(this._blockValues(draftBlocks[d]));
            }
            return this._nestBlocks(blocks);
        }

        var gr = new GlideRecord('x_2356682_conflu_0_content_block');
        gr.addQuery('publishing_definition', definitionSysId);
        gr.orderBy('order');
        gr.orderBy('sys_created_on');
        gr.query();
        while (gr.next()) {
            var values = { sys_id: gr.getUniqueValue() };
            for (var i = 0; i < this.BLOCK_FIELDS.length; i++) {
                values[this.BLOCK_FIELDS[i]] = gr.getValue(this.BLOCK_FIELDS[i]);
            }
            blocks.push(this._blockValues(values));
        }
        return this._nestBlocks(blocks);
    },

    BLOCK_FIELDS: ['type', 'name', 'source_table', 'condition', 'columns', 'column_labels', 'max_rows', 'static_value',
        'code_source_field', 'code_language', 'panel_type', 'status_color', 'use_formatting', 'heading_level',
        'layout_type', 'parent_block', 'column_index'],

    /**
     * Fill in the defaults of a block.
     */
    _blockValues: function(values) {
        return {
            sys_id: values.sys_id || '',
            type: values.type || '',
            name: values.name || '',
            source_table: values.source_table || '',
            condition: values.condition || '',
            columns: values.columns || '',
            column_labels: values.column_labels || '',
            max_rows: parseInt(values.max_rows || '50', 10),
            static_value: values.static_value || '',
            code_source_field: values.code_source_field || '',
            code_language: values.code_language || '',
            panel_type: values.panel_type || 'info',
            status_color: values.status_color || 'neutral',
            use_formatting: String(values.use_formatting) === '1' || String(values.use_formatting) === 'true',
            heading_level: Math.min(Math.max(parseInt(values.heading_level, 10) || 2, 1), 6),
            layout_type: this.LAYOUTS[values.layout_type] ? values.layout_type : 'two_equal',
            parent_block: values.parent_block || '',
            column_index: Math.max(parseInt(values.column_index, 10) || 0, 0),
            children: []
        };
    },

    /**
     * Whether a block may be placed in a parent. Confluence allows columns only directly on the page,
     * and does not allow an expandable section inside another.
     */
    canContain: function(parentType, childType) {
        if (parentType === 'layout') {
            return childType !== 'layout';
        }
        return parentType === 'expand' && childType !== 'layout' && childType !== 'expand';
    },

    /**
     * Move blocks into their parents. A block whose parent is missing or cannot contain it stays on the
     * page, so that content never disappears without notice.
     */
    _nestBlocks: function(blocks) {
        var byId = {};
        var i;
        for (i = 0; i < blocks.length; i++) {
            if (blocks[i].sys_id) {
                byId[blocks[i].sys_id] = blocks[i];
            }
        }
        var top = [];
        for (i = 0; i < blocks.length; i++) {
            var parent = byId[blocks[i].parent_block];
            if (parent && this.canContain(parent.type, blocks[i].type)) {
                parent.children.push(blocks[i]);
            } else {
                top.push(blocks[i]);
            }
        }
        return top;
    },

    /**
     * Dispatch to the appropriate builder based on block type.
     * @param {object} block
     * @param {GlideRecord} sourceRecord
     * @returns {Array} array of ADF nodes
     */
    _buildBlockNodes: function(block, sourceRecord) {
        switch (block.type) {
            case 'table':
                return this._buildTableNode(block, sourceRecord);
            case 'code':
                return this._buildCodeNode(block, sourceRecord);
            case 'link':
                return this._buildLinkNode(block, sourceRecord);
            case 'label':
                return this._buildLabelNode(block, sourceRecord);
            case 'bullet_list':
                return this._buildListNode('bulletList', block, sourceRecord);
            case 'panel':
                return this._buildPanelNode(block, sourceRecord);
            case 'status':
                return this._buildStatusNode(block, sourceRecord);
            case 'heading':
                return [{ type: 'heading', attrs: { level: block.heading_level }, content: this._inline(block, block.static_value, sourceRecord) }];
            case 'divider':
                return [{ type: 'rule' }];
            case 'numbered_list':
                return this._buildListNode('orderedList', block, sourceRecord);
            case 'expand':
                return [{
                    type: 'expand',
                    attrs: { title: this._resolveTemplate(block.static_value, sourceRecord) },
                    content: this._buildChildren(block.children, sourceRecord)
                }];
            case 'layout':
                return this._buildLayoutNode(block, sourceRecord);
            default:
                return [];
        }
    },

    /**
     * Content of a section or column. Confluence rejects these when they are empty.
     */
    _buildChildren: function(blocks, sourceRecord) {
        var nodes = [];
        for (var i = 0; i < blocks.length; i++) {
            nodes = nodes.concat(this._buildBlockNodes(blocks[i], sourceRecord));
        }
        return nodes.length > 0 ? nodes : [this._paragraph('')];
    },

    _buildLayoutNode: function(block, sourceRecord) {
        var widths = this.LAYOUTS[block.layout_type];
        var columns = [];
        var i;
        for (i = 0; i < widths.length; i++) {
            columns.push([]);
        }
        for (i = 0; i < block.children.length; i++) {
            // Blocks from a column that no longer exists move to the last one
            columns[Math.min(block.children[i].column_index, columns.length - 1)].push(block.children[i]);
        }
        var content = [];
        for (i = 0; i < columns.length; i++) {
            content.push({ type: 'layoutColumn', attrs: { width: widths[i] }, content: this._buildChildren(columns[i], sourceRecord) });
        }
        return [{ type: 'layoutSection', content: content }];
    },

    /**
     * Text of a block as inline nodes, with ${field} placeholders filled in.
     */
    _inline: function(block, template, sourceRecord) {
        if (!block.use_formatting) {
            return this._text(this._resolveTemplate(template, sourceRecord));
        }
        return this._formatted(template, sourceRecord, []);
    },

    /**
     * Turn **bold**, *italic* and [text](address) into marks. Placeholders are filled in afterwards, so
     * characters in a record's values never become formatting or links.
     */
    _formatted: function(template, sourceRecord, marks) {
        var pattern = /\*\*(.+?)\*\*(?!\*)|\*([^*\s](?:[^*]*[^*\s])?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
        var nodes = [];
        var last = 0;
        var match;
        while ((match = pattern.exec(template)) !== null) {
            nodes = nodes.concat(this._textWithBreaks(template.substring(last, match.index), sourceRecord, marks));
            if (match[1]) {
                nodes = nodes.concat(this._formatted(match[1], sourceRecord, marks.concat({ type: 'strong' })));
            } else if (match[2]) {
                nodes = nodes.concat(this._formatted(match[2], sourceRecord, marks.concat({ type: 'em' })));
            } else {
                var href = this._resolveTemplate(match[4], sourceRecord).trim();
                var isLink = /^(https?:\/\/|mailto:)/i.test(href);
                nodes = nodes.concat(this._textWithBreaks(match[3], sourceRecord, isLink ? marks.concat({ type: 'link', attrs: { href: href } }) : marks));
            }
            last = match.index + match[0].length;
        }
        return nodes.concat(this._textWithBreaks(template.substring(last), sourceRecord, marks));
    },

    _textWithBreaks: function(template, sourceRecord, marks) {
        var lines = this._resolveTemplate(template, sourceRecord).split(/\r?\n/);
        var nodes = [];
        for (var i = 0; i < lines.length; i++) {
            if (i > 0) {
                nodes.push({ type: 'hardBreak' });
            }
            nodes = nodes.concat(this._text(lines[i], marks.length > 0 ? marks : null));
        }
        return nodes;
    },

    /**
     * Text content for a node. Confluence rejects empty text nodes, so empty text gives no nodes.
     */
    _text: function(text, marks) {
        if (!text) {
            return [];
        }
        var node = { type: 'text', text: text };
        if (marks) {
            node.marks = marks;
        }
        return [node];
    },

    _paragraph: function(text, marks) {
        return { type: 'paragraph', content: this._text(text, marks) };
    },

    /**
     * Query the records a table or list block shows.
     * ${field} placeholders in the condition become the source record's stored values, because
     * queries compare stored values rather than display values. Carets are doubled so that a value
     * cannot add terms to the query.
     * The caller must skip records that _canReadRecord() refuses.
     */
    _queryBlockRecords: function(tableName, block, sourceRecord) {
        var gr = new GlideRecord(tableName);
        if (block.condition) {
            var self = this;
            var unreadable = false;
            var query = block.condition.replace(/\$\{([^}]+)\}/g, function(match, fieldName) {
                if (!self._canRead(sourceRecord, fieldName.trim())) {
                    unreadable = true;
                    return '';
                }
                return (sourceRecord.getValue(fieldName.trim()) || '').replace(/\^/g, '^^');
            });
            // ServiceNow ignores the invalid parts of a query, which would show more records
            if (!gr.isEncodedQueryValid(query)) {
                throw new Error('The Condition on content block "' + block.name + '" is not valid for its Source Table.');
            }
            gr.addEncodedQuery(query);
            if (unreadable) {
                // Without the value, the query would show unrelated records. Match nothing instead.
                gr.addQuery('sys_id', 'unreadable');
            }
        }
        gr.setLimit(block.max_rows);
        gr.query();
        return gr;
    },

    _canReadRecord: function(gr) {
        if (!this.readChecked || gr.canRead()) {
            return true;
        }
        this.hidden++;
        return false;
    },

    /**
     * Display value of a column, which may be a related field such as assigned_to.name.
     */
    _columnValue: function(gr, column) {
        var element = gr.getElement(column);
        if (!this._canRead(gr, column)) {
            return '';
        }
        return (this._exists(element) && element.getDisplayValue()) || '';
    },

    /**
     * Build a table ADF node from a content block.
     */
    _buildTableNode: function(block, sourceRecord) {
        var columns = block.columns ? block.columns.split(',') : [];
        var labels = block.column_labels ? block.column_labels.split(',') : [];

        if (columns.length === 0) {
            return [];
        }

        var rows = [];

        // Header row
        var headerCells = [];
        for (var h = 0; h < columns.length; h++) {
            var heading = (labels[h] || '').trim() || columns[h].trim();
            headerCells.push({ type: 'tableHeader', content: [this._paragraph(heading)] });
        }
        rows.push({ type: 'tableRow', content: headerCells });

        // Data rows - query from source_table or use the sourceRecord's table
        var tableName = block.source_table || sourceRecord.getTableName();
        var gr = this._queryBlockRecords(tableName, block, sourceRecord);

        while (gr.next()) {
            if (!this._canReadRecord(gr)) {
                continue;
            }
            var dataCells = [];
            for (var c = 0; c < columns.length; c++) {
                var val = this._columnValue(gr, columns[c].trim());
                dataCells.push({ type: 'tableCell', content: [this._paragraph(val)] });
            }
            rows.push({ type: 'tableRow', content: dataCells });
        }

        return [{ type: 'table', content: rows }];
    },

    /**
     * Build a code block ADF node.
     */
    _buildCodeNode: function(block, sourceRecord) {
        var codeText = '';
        if (block.code_source_field && sourceRecord) {
            codeText = (this._canRead(sourceRecord, block.code_source_field) && sourceRecord.getValue(block.code_source_field)) || '';
        } else if (block.static_value) {
            codeText = this._resolveCode(block.static_value, sourceRecord);
        }

        var language = block.code_language || 'none';

        return [{
            type: 'codeBlock',
            attrs: { language: language },
            content: this._text(codeText)
        }];
    },

    /**
     * Fill in ${field} in code. Languages such as JavaScript use ${...} too, so anything that is not a
     * field of the record stays as typed.
     */
    _resolveCode: function(code, sourceRecord) {
        if (!sourceRecord) {
            return code;
        }
        var self = this;
        return code.replace(/\$\{\s*([\w.]+)\s*\}/g, function(match, fieldName) {
            return self._exists(sourceRecord.getElement(fieldName)) ? self._resolveFieldValue(fieldName, sourceRecord) : match;
        });
    },

    /**
     * Build a link paragraph ADF node.
     */
    _buildLinkNode: function(block, sourceRecord) {
        var linkText = this._resolveTemplate(block.static_value, sourceRecord) || 'Link';
        // If static_value contains URL format "text|url", split it
        var parts = linkText.split('|');
        var url = (parts.length > 1 ? parts[1] : parts[0]).trim();
        var text = parts[0].trim() || url;

        return [this._paragraph(text, url ? [{ type: 'link', attrs: { href: url } }] : null)];
    },

    /**
     * Build a label/paragraph ADF node.
     */
    _buildLabelNode: function(block, sourceRecord) {
        return [{ type: 'paragraph', content: this._inline(block, block.static_value, sourceRecord) }];
    },

    /**
     * Build a list ADF node.
     * @param {string} listType - 'bulletList' or 'orderedList'
     */
    _buildListNode: function(listType, block, sourceRecord) {
        var items = [];
        if (block.static_value) {
            // Static value: newline-separated list items
            var text = block.use_formatting ? block.static_value : this._resolveTemplate(block.static_value, sourceRecord);
            var lines = text.split('\n');
            for (var i = 0; i < lines.length; i++) {
                var line = lines[i].trim();
                var content = block.use_formatting ? this._formatted(line, sourceRecord, []) : this._text(line);
                if (content.length > 0) {
                    items.push({ type: 'listItem', content: [{ type: 'paragraph', content: content }] });
                }
            }
        } else if (block.source_table && block.columns) {
            // Dynamic: query records and use first column as list item text
            var col = block.columns.split(',')[0].trim();
            var gr = this._queryBlockRecords(block.source_table, block, sourceRecord);
            while (gr.next()) {
                var itemText = this._canReadRecord(gr) && this._columnValue(gr, col);
                if (itemText) {
                    items.push({ type: 'listItem', content: [this._paragraph(itemText)] });
                }
            }
        }

        if (items.length === 0) {
            return [];
        }

        return [{ type: listType, content: items }];
    },

    /**
     * Build a panel ADF node.
     */
    _buildPanelNode: function(block, sourceRecord) {
        return [{
            type: 'panel',
            attrs: { panelType: block.panel_type },
            content: [{ type: 'paragraph', content: this._inline(block, block.static_value, sourceRecord) }]
        }];
    },

    /**
     * Build a status badge ADF node.
     */
    _buildStatusNode: function(block, sourceRecord) {
        var text = this._resolveTemplate(block.static_value, sourceRecord) || 'Status';

        return [{
            type: 'paragraph',
            content: [{
                type: 'status',
                attrs: { text: text, color: block.status_color }
            }]
        }];
    },

    /**
     * Resolve ${field_name} placeholders in a template string using source record values.
     * @param {string} template
     * @param {GlideRecord} sourceRecord
     * @returns {string}
     */
    _resolveTemplate: function(template, sourceRecord) {
        if (!template || !sourceRecord) {
            return template || '';
        }

        var self = this;
        return template.replace(/\$\{([^}]+)\}/g, function(match, fieldName) {
            return self._resolveFieldValue(fieldName.trim(), sourceRecord);
        });
    },

    type: 'ContentBuilder'
};
