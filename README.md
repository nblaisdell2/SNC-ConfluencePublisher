# Confluence Publisher

A ServiceNow scoped application that publishes record data from any ServiceNow table to **Atlassian Confluence Cloud** pages — either on demand from a form button, or automatically from ServiceNow Flow Designer.

|                    |                                                                                 |
| ------------------ | ------------------------------------------------------------------------------- |
| **Application**    | Confluence Publisher                                                            |
| **Scope**          | `x_2356682_conflu_0`                                                            |
| **Package sys_id** | `73a6e740c1c6a7dbbb25f741942a9994`                                              |
| **Confluence API** | Cloud REST API **v2** (`/wiki/api/v2/...`), with a v1 fallback for space lookup |
| **Page format**    | ADF (Atlas Document Format)                                                     |
| **Auth**           | Atlassian OAuth 2.0, `client_credentials` grant, service-account style          |

---

## Table of contents

- [What it does](#what-it-does)
- [Architecture](#architecture)
- [Setup](#setup)
- [Process flow](#process-flow)
- [Content strategies](#content-strategies)
- [Data model](#data-model)
- [Script Includes](#script-includes)
- [Flow Designer components](#flow-designer-components)
- [UI components](#ui-components)
- [Content block reference](#content-block-reference)
- [Placeholder syntax](#placeholder-syntax)
- [Troubleshooting](#troubleshooting)
- [Known gaps and cleanup candidates](#known-gaps-and-cleanup-candidates)
- [Repository layout](#repository-layout)

---

## What it does

You define a **Publishing Definition** that says: _"For records on this table matching this condition, build a page with this title and this content, and put it in this Confluence space."_

From there the app can:

- **Publish in bulk** — click a form button on the definition and every matching record gets a page.
- **Publish a single record from a flow** — call the `Publish Record to Confluence` subflow from any Flow Designer flow, business rule trigger, or scheduled job.
- **Create or update intelligently** — the app detects whether the page already exists (by title, or by a stored page ID) and either creates it, updates it with a new version, or skips it.
- **Track everything** — every attempt writes a **Publish Run** audit record; every successful page writes a **Page Link** record mapping the ServiceNow record to its Confluence page ID and version.

---

## Architecture

```mermaid
flowchart TD
    subgraph SN["ServiceNow — scope x_2356682_conflu_0"]
        UIA["UI Action:<br/>Publish to Confluence"]
        FLOW["Flow Designer flow<br/>(trigger of your choice)"]
        SUB["Subflow:<br/>Publish Record to Confluence"]
        ACT["Action:<br/>Publish Record"]
        CP["Script Include:<br/>ConfluencePublisher"]
        CB["Script Include:<br/>ContentBuilder"]
        T1[("Publishing Definition")]
        T2[("Content Block")]
        T3[("Connection Config")]
        T4[("Page Link")]
        T5[("Publish Run")]
    end

    CONF["Confluence Cloud<br/>api.atlassian.com"]
    AUTH["auth.atlassian.com<br/>/oauth/token"]

    UIA --> CP
    FLOW --> SUB
    SUB --> ACT --> CP
    CP --> CB
    CP --> AUTH
    CP <--> CONF
    T1 -.-> CP
    T2 -.-> CB
    T3 -.-> CP
    CP --> T4
    CP --> T5
```

There are two entry points into the same engine:

| Entry point                                  | Scope of work                                       | Implementation                                                            |
| -------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------- |
| **UI Action** (`Publish to Confluence`)      | **All** records matching the definition's condition | `ConfluencePublisher.publish(definitionSysId)` — queues one Publish Run per record, published in the background |
| **Subflow** (`Publish Record to Confluence`) | **One** record                                      | `ConfluencePublisher.publishRecord(...)`, called by the **Publish Record** action |

Both paths use the same publishing code, so behaviour is consistent.

---

## Setup

### 1. Create the Atlassian OAuth 2.0 app

In the [Atlassian Developer Console](https://developer.atlassian.com/console/myapps/):

1. Create an app and enable the **Confluence** product.
2. Add the API scopes your integration needs — at minimum read/write on Confluence content and read on spaces (`read:page:confluence`, `write:page:confluence`, `read:space:confluence` for granular scopes).
3. Note the **Client ID** and **Client Secret**.
4. Authorize the app against your Confluence site so it has a service-account identity there.

> This app authenticates with the **`client_credentials`** grant and passes `audience=api.atlassian.com` on the token request. It is _not_ a per-user 3LO flow — the integration acts as a service account, so whatever that app principal can see in Confluence is what ServiceNow can publish to.

### 2. Find your Cloud ID

```
https://<your-site>.atlassian.net/_edge/tenant_info
```

Returns `{"cloudId":"..."}`. You'll need this for the Connection Config record.

### 3. Create the ServiceNow OAuth entity

**System OAuth → Application Registry → New → Connect to a third party OAuth Provider**

| Field              | Value                                    |
| ------------------ | ---------------------------------------- |
| Name               | Any name                                 |
| Client ID          | from Atlassian                           |
| Client Secret      | from Atlassian                           |
| Default Grant Type | Client Credentials                       |
| Token URL          | `https://auth.atlassian.com/oauth/token` |
| Send Credentials   | As Request Body Parameters               |

The credentials belong to the instance and are never part of the app, so each instance needs its own record. `ConfluencePublisher._getAccessToken()` reads the record chosen on the Connection Config, decrypts the secret, and requests the token itself so it can add the `audience` parameter Atlassian requires.

### 4. Create a Connection Config

**Confluence Publisher → Configuration → Connection Config → New**

| Field             | Example                                | Notes                                          |
| ----------------- | -------------------------------------- | ---------------------------------------------- |
| Name              | `Guardian Confluence`                  | Display value                                  |
| Site URL          | `https://your-site.atlassian.net/wiki` | Reference/documentation only                   |
| Cloud ID          | `1a2b3c4d-...`                         | **Required** — used to build every API URL     |
| Default Space Key | `PLATFORM`                             | Fallback when a definition doesn't set its own |
| OAuth Credentials | `Confluence`                           | **Required** — the record from step 3          |

### 5. Create a Publishing Definition

**Confluence Publisher → Publishing Definitions → New**

| Field                    | Notes                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| Name                     | Label for the definition                                                                          |
| Connection Config        | **Mandatory** reference to the record above                                                       |
| Source Table             | The ServiceNow table to publish from                                                              |
| Condition                | **Mandatory**. Selects the records the **Publish to Confluence** button publishes. Flows ignore it |
| Target Space Key         | **Mandatory**; overrides the Connection Config default                                            |
| Parent Page ID           | Optional; new pages are nested under it. Also used as a fallback for space ID resolution          |
| Template Page ID         | Optional; if set, switches to **Template mode**                                                   |
| Title Template           | **Mandatory**; supports `${field}` placeholders, e.g. `Incident ${number} — ${short_description}` |
| Version Message Template | Optional; supports `${field}`. Defaults to `Updated from ServiceNow`                              |
| Mode                     | `create` / `update` / `upsert` (default `upsert`)                                                 |
| Max Records              | Default `100`. The button publishes nothing if the condition matches more than this |
| Match Strategy           | `by_stored_page_id` (default) or `by_title_in_space`                                              |
| Take Over Existing Pages | Only for `by_title_in_space`. Allows replacing a page this app didn't publish. Default off        |
| Active                   | Must be `true` — the UI Action is hidden and `publish()` aborts otherwise                         |

Selecting a Connection Config auto-fills **Target Space Key** from its default (client script).

### 6. Add Content Blocks (unless using Template mode)

**Related list on the Publishing Definition → Content Blocks → New.** Blocks render in `sys_created_on` order. See [Content block reference](#content-block-reference).

### 7. Publish

Click **Publish to Confluence** on the definition form and confirm the number of records. They are published in the background; follow progress under **Publish Runs**. Or wire the subflow into a flow.

### 8. Give people access

| Role | Can do |
| ---- | ------ |
| `x_2356682_conflu_0.user` | View all of the app's records and publish with existing definitions |
| `x_2356682_conflu_0.admin` | Also manage Connection Configs, Publishing Definitions and Content Blocks, and delete Publish Runs and Page Links |

Publishing reads source records **without checking access rules (ACLs)**, so anyone who can edit a definition can publish almost any table. Give the admin role only to people you trust with that. The button does leave out records that a query business rule hides from the user. For example, ServiceNow hides most incidents from people without the `itil` role, so they may see "No records that you can see match the condition". Creating the OAuth record in step 3 needs a ServiceNow administrator.

### 9. Cross-scope privileges

The app ships with `sys_scope_privilege` records granting read on `oauth_entity`, `oauth_entity_profile`, `problem`, and `sc_task`, plus execute on the `RESTMessageV2`, `GlideOAuthClient`, and `GlideRecord` scriptables it uses. **Publishing from a source table not already covered will prompt for a new cross-scope privilege on first run** — approve it in _System Applications → Application Restricted Caller Access_.

---

## Process flow

### Bulk path (UI Action)

```mermaid
sequenceDiagram
    participant U as User
    participant P as ConfluencePublisher
    participant B as ContentBuilder
    participant C as Confluence Cloud

    U->>P: click Publish to Confluence
    P-->>U: confirm the number of records
    U->>P: publish(definitionSysId)
    P->>P: check definition, condition and Max Records
    P->>P: save one "queued" Publish Run per record
    P-->>U: "Publishing N record(s) in the background"
    Note over P: event queue, one batch of 20 at a time
    P->>C: resolve space ID, read template page
    loop each queued run
        P->>C: find existing page (stored ID or title)
        P->>B: build ADF body
        P->>C: create, update or skip
        P->>P: save Page Link, update Publish Run
    end
```

The app has its own event queue, which handles one event at a time across the whole instance, so two background jobs never publish the same record. A scheduled job runs every 5 minutes to start retries that are due and to close runs that were interrupted for more than 30 minutes.

### Single-record path (Flow Designer)

The `Publish Record to Confluence` subflow has one step, the **Publish Record** action. It calls `ConfluencePublisher.publishRecord()`, which uses the same code as the button. Its `status` output is `success`, `skipped`, `queued` or `error`. `queued` means Confluence was busy and the record will be retried in the background.

### When something fails

- Setup problems (inactive definition, missing Cloud ID or credentials, unknown space, unreadable template) stop the publish and save one Publish Run with status `error`.
- If Confluence replies 429 (too many requests) or 503 (unavailable), the run goes back to `queued` and is retried up to three times, waiting at least 1, 2, then 4 minutes, or as long as Confluence asks (up to an hour). Custom ADF runs are not retried.
- An expired access token is replaced once per request.
- A failed page lookup is an error for that record. Only a 404, an empty search result, or a trashed or archived page counts as "no existing page", so an outage never creates duplicates.

### Create vs. update vs. skip

`_determineOperation()` combines **Match Strategy** (how to find an existing page) with **Mode** (what to do about it):

|                   | Existing page found | No existing page |
| ----------------- | ------------------- | ---------------- |
| **Mode = create** | `skip`              | `create`         |
| **Mode = update** | `update`            | `skip`           |
| **Mode = upsert** | `update`            | `create`         |

**Match strategies:**

- `by_title_in_space` — queries `GET /spaces/{spaceId}/pages?title=...&status=current`. It only updates a page this definition already published for the same record. Any other page is an error, unless no record is linked to it and **Take Over Existing Pages** is selected.
- `by_stored_page_id` (default) — reads the **Page Link** record for `(source_table, source_id, publishing_definition)` and verifies the page still exists. Titles can change safely. If the Page Link is deleted, the app tries to create a new page, which Confluence refuses when the title is still in use.

### Space ID resolution

Confluence v2 needs a numeric space **ID**, not the space **key**. `_getSpaceId()` tries three things in order:

1. `GET /wiki/api/v2/spaces?keys={key}`
2. If a **Parent Page ID** is configured — `GET /wiki/api/v2/pages/{parentId}` and read `spaceId` off the page _(most reliable for personal spaces, where the v2 keys lookup often returns an empty result set)_
3. `GET /wiki/rest/api/space/{key}` (v1 fallback)

If all of them fail, the error message lists the result of each attempt.

---

## Content strategies

The app picks one of three, in this priority order:

### 1. Custom ADF (highest priority)

Pass a full ADF document object as the second argument:

```javascript
var adf = {
  type: "doc",
  version: 1,
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Change ${number}" }],
    },
    { type: "paragraph", content: [{ type: "text", text: "${description}" }] },
  ],
};

new x_2356682_conflu_0.ConfluencePublisher().publish(
  "<definition_sys_id>",
  adf,
);
```

The document is deep-cloned per record and `${field}` placeholders inside text nodes are resolved against that record. Content Blocks are ignored.

> Only reachable from server script — the Flow Action `Build Page Content` does not expose this mode.

### 2. Template mode

Triggered when **Template Page ID** is set on the definition.

1. The template page's ADF is fetched via `?body-format=atlas_doc_format`.
2. `ContentBuilder.buildBlockMap()` renders every Content Block into ADF nodes, keyed by block **Name**.
3. `resolveTemplateDocument()` walks the template:
   - A paragraph or heading whose text is _essentially just_ `${placeholders}` (nothing but whitespace and `- : ,` left after stripping them) is **replaced wholesale** by the matching block's ADF nodes.
   - Anything else has its placeholders **resolved inline** as text. A block that renders to a single simple paragraph gets inlined as plain text; a complex block (table, list, panel) that can't be inlined renders the literal marker `[Block: name]`.
   - Placeholders with no matching block resolve to the source record's field display value.

If the template fetch fails, the Flow Action falls back to Content Blocks mode with a warning; the Script Include path aborts with an error message instead.

### 3. Content Blocks mode (default)

No template configured — all blocks for the definition are rendered in `sys_created_on` order and concatenated into a single ADF document.

---

## Data model

```mermaid
erDiagram
    CONNECTION_CONFIG ||--o{ PUBLISHING_DEFINITION : "configures"
    PUBLISHING_DEFINITION ||--o{ CONTENT_BLOCK : "composed of"
    PUBLISHING_DEFINITION ||--o{ PAGE_LINK : "tracks"
    PUBLISHING_DEFINITION ||--o{ PUBLISH_RUN : "audits"
```

All five tables are standalone (no `super_class`), non-extensible, `public` access, with `create_access_controls = false`.

### `x_2356682_conflu_0_connection_config` — Connection Config

Confluence site connection details. Referenced by every Publishing Definition.

| Field               | Type   | Len  | Mandatory | Notes                                                                      |
| ------------------- | ------ | ---- | --------- | -------------------------------------------------------------------------- |
| `name`              | String | 100  | ✅        | Display value                                                              |
| `site_url`          | URL    | 1024 | ✅        | Reference only — API calls use `api.atlassian.com/ex/confluence/{cloudId}` |
| `cloud_id`          | String | 100  |           | **Effectively required** — publishing aborts without it                    |
| `oauth_entity`      | Reference → `oauth_entity` | 32 | ✅ | OAuth credentials used for this site |
| `default_space_key` | String | 40   |           | Fallback space key                                                         |

### `x_2356682_conflu_0_publishing_definition` — Publishing Definition

The central configuration record.

| Field                      | Type                          | Len  | Mandatory | Default             | Notes                                     |
| -------------------------- | ----------------------------- | ---- | --------- | ------------------- | ----------------------------------------- |
| `name`                     | String                        | 100  | ✅        |                     | Display value                             |
| `connection_config`        | Reference → Connection Config |      | ✅        |                     |                                           |
| `source_table`             | Table Name                    | 80   |           |                     | Table to publish from                     |
| `condition`                | Conditions                    | 4000 | ✅        |                     | Encoded query — **bulk path only**        |
| `target_space_key`         | String                        | 40   | ✅        |                     | Overrides config default                  |
| `parent_page_id`           | String                        | 40   |           |                     | Nests new pages; also a space-ID fallback |
| `template_page_id`         | String                        | 40   |           |                     | Presence switches on Template mode        |
| `title_template`           | String                        | 200  | ✅        |                     | Supports `${field}`                       |
| `version_message_template` | String                        | 200  |           |                     | Supports `${field}`                       |
| `mode`                     | Choice                        | 40   |           | `upsert`            | `create` / `update` / `upsert`            |
| `match_strategy`           | Choice                        | 40   |           | `by_stored_page_id` | `by_stored_page_id` / `by_title_in_space` |
| `max_records`              | Integer                       |      |           | `100`               | Limit for the button                      |
| `take_over_pages`          | True/False                    |      |           | `false`             | Allows replacing unlinked pages by title  |
| `active`                   | Boolean                       |      |           | `true`              | Inactive definitions cannot be published  |

**Related lists:** Content Blocks, Publish Runs, Page Links.

### `x_2356682_conflu_0_content_block` — Content Block

One piece of page content. See [Content block reference](#content-block-reference) for which fields each type uses.

| Field                   | Type                              | Len  | Mandatory | Default | Notes                                                                        |
| ----------------------- | --------------------------------- | ---- | --------- | ------- | ---------------------------------------------------------------------------- |
| `name`                  | String                            | 100  | ✅        |         | Display value; **also the placeholder key in Template mode**                 |
| `publishing_definition` | Reference → Publishing Definition |      |           |         | Parent                                                                       |
| `type`                  | Choice                            | 40   | ✅        | `label` | `table`, `code`, `link`, `label`, `bullet_list`, `panel`, `status`, `script` |
| `static_value`          | String                            | 1000 |           |         | Literal text; supports `${field}`                                            |
| `source_table`          | Table Name                        | 80   |           |         | For `table` / `bullet_list`                                                  |
| `condition`             | Conditions                        | 4000 |           |         | Filter for table and list blocks; supports `${field}`                        |
| `columns`               | Field List                        | 4000 |           |         | Fields from Source Table, including inherited and related fields             |
| `column_labels`         | String                            | 500  |           |         | Comma-separated headers; defaults to `columns`                               |
| `max_rows`              | Integer                           |      |           | `50`    | Row cap for dynamic queries                                                  |
| `code_source_field`     | String                            | 80   |           |         | Field to pull code text from                                                 |
| `code_language`         | Choice                            | 40   |           |         | 62 languages; **reused as panel type and status colour**                     |
| `script`                | Script                            | 8000 |           |         | ⚠️ Field exists but no builder implementation                                |

### `x_2356682_conflu_0_page_link` — Page Link

Maps a ServiceNow record to the Confluence page it produced. Upserted on every successful publish.

| Field                   | Type        | Notes                     |
| ----------------------- | ----------- | ------------------------- |
| `source_table`          | String (80) |                           |
| `source_id`             | String (32) | Source record sys_id      |
| `publishing_definition` | Reference   |                           |
| `confluence_page_id`    | String (40) |                           |
| `last_published`        | Date/Time   |                           |
| `last_version`          | Integer     | Confluence version number |

The uniqueness key is the triple `(source_table, source_id, publishing_definition)` — the same record can have separate pages under different definitions.

### `x_2356682_conflu_0_publish_run` — Publish Run

Audit log and work queue. One row per publish of a record; retries update the same row.

| Field                        | Type               | Len     | Notes                                          |
| ---------------------------- | ------------------ | ------- | ---------------------------------------------- |
| `publishing_definition`      | Reference          |         |                                                |
| `source_table` / `source_id` | String             | 80 / 32 |                                                |
| `operation`                  | Choice             | 40      | `create` / `update`; blank if skipped or failed before a page was sent |
| `status`                     | Choice (mandatory) | 40      | `queued` / `in_progress` / `success` / `error` / `skipped` (`retried` is unused) |
| `retry_count`                | Integer            |         | Times the run was put back in the queue        |
| `next_attempt`               | Date/Time          |         | Earliest time of the next retry                |
| `http_status`                | Integer            |         | Blank when no page request was answered        |
| `page_id`                    | String             | 40      |                                                |
| `page_url`                   | URL                | 1024    | `_links.base` + `_links.webui`                 |
| `version`                    | Integer            |         |                                                |
| `error_message`              | String             | 4000    | Confluence's own error text where available    |
| `request_payload`            | String             | 65000   | Page title and IDs, when Confluence rejects a page |

---

## Script Includes

### `ConfluencePublisher`

`x_2356682_conflu_0.ConfluencePublisher` — orchestrator, API client, and audit writer. `package_private`, not client-callable.

**Public:**

| Method                                  | Purpose                                                                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `publish(definitionSysId, [customAdf])` | Bulk entry point. Checks the definition and queues a Publish Run per record. With custom ADF it publishes immediately |
| `countRecords(definitionSysId)` | Number of records `publish()` would publish; throws if it would refuse |
| `processQueue(definitionSysId)` | Publishes a batch of queued runs. Called by the script action |
| `resumeQueue()` | Restarts due runs and closes interrupted ones. Called by the scheduled job |
| `publishRecord(definitionSysId, sourceTable, sourceSysId)` | Publishes one record and returns `{ status, page_id, page_url, error_message }`. Never throws |

**Internal (also called directly by the Flow Actions):**

| Method                                             | Purpose                                                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `_getDefinition(sysId)`                            | Returns a plain object of definition fields                                                      |
| `_getConnectionConfig(sysId)`                      | Returns `{ name, site_url, default_space_key, cloud_id }`; throws if incomplete                                      |
| `_getSourceIds(definition)`                        | IDs of the records matching the condition. Throws if it is empty, invalid or over Max Records    |
| `_determineContentStrategy(definition, customAdf)` | `template` / `content_blocks` / `custom_adf`                                                     |
| `_buildAdfBody(...)`                               | Dispatches to `ContentBuilder` per strategy                                                      |
| `_determineOperation(...)`                         | `create` / `update` / `skip` + existing page ID and version                                      |
| `_getSpaceId(cloudId, spaceKey, parentPageId)`     | Three-tier space ID resolution                                                                   |
| `_findPageByTitle(cloudId, spaceId, title)`        | Title lookup within a space                                                                      |
| `_getPageDetails(cloudId, pageId)`                 | Fetch a page (used to verify a stored ID)                                                        |
| `_fetchTemplateBody(cloudId, templatePageId)`      | Fetch + parse `body.atlas_doc_format.value`                                                      |
| `_createPage(...)` / `_updatePage(...)`            | `POST` / `PUT` against v2 pages                                                                  |
| `_makeRequest(method, cloudId, path, body)`        | Sends a request, replacing a rejected token once. Throws if there is no token or Confluence is busy |
| `_getAccessToken(cloudId)`                         | Manual `client_credentials` token request with `audience=api.atlassian.com`; cached until rejected |
| `_upsertPageLink(...)` / `_logPublishRun(...)`     | Tracking writes                                                                                  |
| `_resolveTemplate(template, sourceGr)`             | `${field}` substitution, display value preferred                                                 |

**Error handling:** the internal methods throw an `Error` with a readable message. `publish()` and `publishRecord()` catch it and save it as a Publish Run, and one bad record doesn't stop a bulk run.

### `ConfluencePublisherAjax`

Tells the button how many records would be published. Requires the user role.

### `ContentBuilder`

`x_2356682_conflu_0.ContentBuilder` — pure ADF assembly. Makes no HTTP calls.

| Method                                                                                                                                        | Purpose                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `buildDocument(definitionSysId, sourceRecord)`                                                                                                | Content Blocks mode — sequential assembly into `{ type: 'doc', version: 1, content: [...] }` |
| `buildBlockMap(definitionSysId, sourceRecord)`                                                                                                | Template mode — `{ blockName: [adfNodes] }`                                                  |
| `resolveTemplateDocument(templateAdf, blockMap, sourceRecord)`                                                                                | Recursive template resolution                                                                |
| `_buildBlockNodes(block, sourceRecord)`                                                                                                       | Type dispatcher                                                                              |
| `_buildTableNode` / `_buildCodeNode` / `_buildLinkNode` / `_buildLabelNode` / `_buildBulletListNode` / `_buildPanelNode` / `_buildStatusNode` | Per-type ADF emitters                                                                        |
| `_resolveTemplate(template, sourceRecord)`                                                                                                    | `${field}` substitution                                                                      |

---

## Flow Designer components

### Actions

The subflow uses **Publish Record** (`publishing_definition`, `source_table`, `source_record_id` → `status`, `page_id`, `page_url`, `error_message`). The actions below are separate building blocks for custom flows and are not used by the shipped subflow.

| Action                         | Inputs                                                                                                                                                                                                                | Outputs                                                                                                                       | Notes                                                                                                                                                                                |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Get Publishing Context**     | `source_table`, `source_record_id`, `publishing_definition` (all mandatory)                                                                                                                                           | `operation`, `cloud_id`, `space_id`, `page_title`, `existing_page_id`, `current_version`, `parent_page_id`, `connection_name` | Fails if the definition, connection or space is not usable                                                                          |
| **Build Page Content**         | `source_table`, `source_record_id`, `publishing_definition` (all mandatory)                                                                                                                                           | `adf_content` (JSON string)                                                                                                   | Chooses template vs. blocks; fails if the template cannot be read                                                                                                                     |
| **Publish Page to Confluence** | `cloud_id`, `space_id`, `page_title`, `adf_content`, `operation` (mandatory); `parent_page_id`, `existing_page_id`, `current_version`, `version_message`, `source_table`, `source_record_id`, `publishing_definition` | `status`, `page_id`, `page_url`, `version`, `error_message`                                                                   | Also writes the Publish Run and Page Link. Any `operation` other than `create`/`update` returns `status = 'error'`                                                                   |
| **Append Content to ADF**      | `adf_document`, `content_to_append` (mandatory); `insert_position` (`start` / `end`, defaults `end`)                                                                                                                  | `adf_document`                                                                                                                | **Extension hook.** Pure JSON merge — no ServiceNow or Confluence access. Drop it between Build and Publish in your own flow to inject custom nodes. Not used by the shipped subflow |
| **Test Confluence Action**     | —                                                                                                                                                                                                                     | `space_list`                                                                                                                  | Development scratch action; safe to delete                                                                                                                                           |

### Subflow — `Publish Record to Confluence`

|                   |                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------- |
| **Internal name** | `publish_record_to_confluence`                                                      |
| **Run as**        | System user                                                                         |
| **Status**        | Published, active                                                                   |
| **Inputs**        | `source_table`, `source_record_id`, `publishing_definition` (all mandatory strings) |
| **Outputs**       | `status`, `page_id`, `page_url`, `error_message`                                    |

The reusable unit — call this from your own flows rather than the actions individually.

### Flows

**`Sample - Publish Incident to Confluence on Update`** _(published, active)_

| Step    | Detail                                                                                                                      |
| ------- | --------------------------------------------------------------------------------------------------------------------------- |
| Trigger | Record **Created or Updated** on `incident`, condition `priority=1`                                                         |
| 1       | **Look Up Record** on `x_2356682_conflu_0_publishing_definition` where `source_table=incident^active=true`, use first match |
| 2       | **If** definition `sys_id` `ISNOTEMPTY`                                                                                     |
| 3       | Call subflow **Publish Record to Confluence**                                                                               |
| 4       | **If** subflow `status = error`                                                                                             |
| 5       | **Log** at `error`: `Confluence publish failed for incident {{number}}: {{error_message}}`                                  |

A working reference implementation — copy it as the starting point for a real flow. **Its trigger is set to run once per incident**, so later updates to the same incident are not published. Change **Run Trigger** in your copy to publish every update.

**`Problem Reviews to Confluence`** _(draft, inactive)_

Work in progress. Uses a custom **trigger template** (`Problem Reviews`) that pre-configures a create-or-update trigger on `problem` with `active=true` and allows additional conditions. The flow body is not yet built out.

---

## UI components

| Artifact                                                                 | Table                 | Behaviour                                                                                                                   |
| ------------------------------------------------------------------------ | --------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **UI Action** `Publish to Confluence` | Publishing Definition | Form button on saved, active definitions; needs the user role. Shows the record count and asks for confirmation, then calls `publish()` |
| **Client Script** `Pre-populate Target Space Key from Connection Config` | Publishing Definition | `onChange` on `connection_config` — copies `default_space_key` into `target_space_key` and shows an info message            |
| **UI Policy** `Show table fields`                                        | Content Block         | `type=table` → shows `source_table`, `condition`, `columns`, `column_labels`, `max_rows`, `condition`                    |
| **UI Policy** `Show code fields`                                         | Content Block         | `type=code` → shows `code_source_field`, `code_language`                                                                    |
| **UI Policy** `Show static value`                                        | Content Block         | `type IN code,link,label,panel,status` → shows `static_value`                                                               |
| **UI Policy** `Show script field`                                        | Content Block         | `type=script` → shows `script`                                                                                              |

All four UI policies have `reverse_if_false = true`, so fields hide again when the type changes.

### Application menu

**Confluence Publisher**

| Order | Module                 | Type       |
| ----- | ---------------------- | ---------- |
| 100   | Publishing Definitions | List       |
| 200   | Create New Definition  | New record |
| 300   | Content Blocks         | List       |
| 400   | _Activity_             | Separator  |
| 500   | Publish Runs           | List       |
| 600   | Page Links             | List       |
| 700   | _Configuration_        | Separator  |
| 800   | Connection Config      | List       |

The menu needs the user role. **Create New Definition** and **Configuration** need the admin role.

---

## Content block reference

| Type            | ADF node                  | Fields used                                                            | Behaviour                                                                                                                                                                                                                                                 |
| --------------- | ------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Label**       | `paragraph`               | `static_value`                                                         | Plain paragraph with `${field}` resolved                                                                                                                                                                                                                  |
| **Link**        | `paragraph` + `link` mark | `static_value`                                                         | Format `Display text\|https://url`. With no pipe, the text doubles as the href                                                                                                                                                                            |
| **Code**        | `codeBlock`               | `code_source_field` **or** `static_value`, `code_language`             | Field wins over static. Language defaults to `none`                                                                                                                                                                                                       |
| **Table**       | `table`                   | `source_table`, `condition`, `columns`, `column_labels`, `max_rows` | Header row from labels (falls back to column names), then one row per record. Cells use display values. `source_table` defaults to the source record's own table. `condition` supports `${field}` — that's how you scope a table to the current record |
| **Bullet List** | `bulletList`              | `static_value` **or** `source_table` + `columns` + `condition`      | Static: newline-separated items. Dynamic: one item per record using the **first** column. Returns nothing if empty                                                                                                                                        |
| **Panel**       | `panel`                   | `static_value`, `code_language` (as `panelType`)                       | Set `code_language` to `info`, `note`, `warning`, `success`, or `error`. Defaults to `info`                                                                                                                                                               |
| **Status**      | `paragraph` > `status`    | `static_value`, `code_language` (as colour)                            | Set `code_language` to `neutral`, `green`, `yellow`, `red`, `blue`, or `purple`. Defaults to `neutral`                                                                                                                                                    |
| **Script**      | —                         | `script`                                                               | ⚠️ **Not implemented** — no case in the dispatcher, renders nothing                                                                                                                                                                                       |

> The `code_language` field doing triple duty as language / panel type / status colour is deliberate but non-obvious. Note it in your block names.

---

## Placeholder syntax

`${field_name}` is resolved in all of: Title Template, Version Message Template, Content Block `static_value`, Content Block `condition`, and text nodes inside a template page or custom ADF document.

Resolution is always `getDisplayValue(field) || getValue(field) || ''` — so `assigned_to` gives the user's name, not their sys_id. The exception is a block's `condition`, which uses stored values because queries compare those. Dot-walking follows whatever `getDisplayValue` supports.

In **Template mode**, `${name}` first tries to match a **Content Block name**; only if there's no match does it fall through to a field lookup. Name your blocks so they don't collide with field names on the source table.

**Example — a table block scoped to the current record:**

- Source Table: `sys_journal_field`
- Condition: `element_id=${sys_id}^element=comments`
- Columns: `sys_created_on,sys_created_by,value`
- Column Labels: `When,Who,Comment`

---

## Troubleshooting

Start with the **Publish Runs** list: failures are saved there with a readable message. Requests that never got a response are also in **System Logs → All**; filter on `ConfluencePublisher`.

| Symptom                                                  | Likely cause                                                                                                                                                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Could not find Confluence space "X"`                    | All three resolution attempts failed. Verify the key, confirm the OAuth app has access to that space, and — for personal spaces — set a Parent Page ID so the fallback can kick in                      |
| `Connection Config "X" has no Cloud ID` / `OAuth Credentials` | Fill in that field on the Connection Config                                                                                                                                 |
| `The OAuth credentials "X" need a Client ID…`            | The Application Registry record chosen on the Connection Config is incomplete |
| `Atlassian refused the OAuth credentials`                | Client ID/secret mismatch, or the app hasn't been authorized against your Confluence site                                                                                                               |
| Publish returns HTTP 400                                 | Usually malformed ADF. Inspect `request_payload` on the Publish Run, and validate the ADF against the [Atlassian ADF viewer](https://developer.atlassian.com/cloud/jira/platform/apis/document/viewer/) |
| `A page titled "X" already exists...` | The definition matches by title and the app didn't publish that page. Change the title, or select **Take Over Existing Pages** |
| Runs stay `queued` | Confluence is busy (see **Next Attempt**), or the scheduled job `Confluence Publisher: resume queued runs` is inactive |
| Update returns HTTP 409                                  | Version conflict — the page changed in Confluence between the version read and the write                                                                                                                |
| Nothing publishes, no errors                             | Definition inactive, condition matches nothing, or every record resolved to `skip` under the current Mode                                                                                               |
| `[Block: name]` shows up on the page                     | A complex block was referenced inside a text run in a template. Put the placeholder in its own paragraph so it expands as a block                                                                       |

---

## Known gaps and cleanup candidates

Documented so they're deliberate choices rather than surprises.

**Behavioural**

1. _(Resolved)_ The subflow's skip branch now ends the flow after assigning `skipped`.
2. _(Resolved)_ Table and list blocks now filter by `condition`.
3. **Block type `script` has no implementation.** The choice, the field, and the UI policy exist; `_buildBlockNodes` has no case, so the block silently renders nothing.
4. **The connection alias is unused.** Nothing reads `sys_alias` `x_2356682_conflu_0.Confluence`.
5. _(Resolved)_ Source records are read once, when they are published.
6. _(Resolved)_ `by_stored_page_id` is the default. Both strategies read the page once per record.
7. _(Resolved)_ 429 and 503 replies are retried. The `retried` status choice is still unused.

8. _(Resolved)_ Pages the app did not publish are not overwritten unless the definition allows it.
9. _(Resolved)_ Bulk publishing needs a condition, has a record limit and asks for confirmation.

**Artifacts to remove**

10. _(Resolved)_ `OAuthConfluenceUtil` was deleted from the app.
11. **`Test Confluence Action`** — development scratch action with a single `space_list` output.
12. **`Problem Reviews to Confluence`** — draft/inactive flow with only a trigger.

**Security**

13. _(Resolved)_ Credentials are no longer part of the app. Earlier commits in this public repository contain an old Client ID and encrypted secret, which were rotated on 2026-12-30.
14. _(Resolved)_ The hardcoded scope sys_id lookups were removed.
15. _(Resolved)_ All five tables, the menu and the button are protected by the app's two roles.

---

## Repository layout

This is a **ServiceNow SDK project** created from the SDK's AIUX template. Tables, scripts, the button and the subflow are SDK source; the remaining records are XML files packaged as they are. The AIUX interface is only a placeholder page so far.

```
/
├── now.config.json        # scope and app sys_id (keep scopeId: it ties the project to the installed app)
├── aiux.json              # AIUX app settings and access rules
├── package.json           # commands and dependencies
├── src/
│   ├── fluent/            # tables, scripts, roles, access rules, queue, publish button, subflow
│   ├── plugin-xmls/       # everything else: forms, lists, menu, policies, older flow actions
│   └── lux/               # AIUX interface (placeholder home page, admins only)
├── test/                  # script include tests (run locally with fake ServiceNow and Confluence)
├── tools/rescope.py       # creates a copy under another vendor code (see below)
└── AGENTS.md, .claude/    # guidance for AI coding agents
```

Records under `src/plugin-xmls/update/` are named `<table>_<sys_id>.xml`, for example `sys_ui_section_*` and `sys_ui_policy_*`. Don't add XML for a table or column defined in `src/fluent/`: the build lets the XML win without a warning.

### Build and install

Requires Node 24.14.1 or later, and an instance on a release that includes the AI Experience Framework (tested on Australia).

```bash
fnm use                                   # or any Node 24
npm install
npx now-sdk auth --add <instance-url> --type basic --alias <alias>   # first time only
npm run build
npm run lint
npm test
npm run deploy -- --auth <alias>
```

Then complete the [Setup](#setup) steps. Changes made directly on the instance are not in this repo until they are pulled back with `now-sdk transform`.

### AIUX interface status

On dev524275 (Australia patch 7) the AIUX page installs but does not open: the platform's own files under `/sncapps/aix/assets/` return 404. ServiceNow's built-in `/aiux/ui/home` fails the same way, so this is an instance limitation, not a fault in this project. The classic forms and lists are unaffected.

`npm run dev` serves the interface locally at `http://localhost/aiux/confluence-publisher/home`, using the instance for sign-in and data.

### Installing under another company's vendor code

A scope is tied to a company's vendor code (`glide.appcreator.company.code`), and an instance rejects apps with another company's code. `tools/rescope.py` creates a copy with a new scope and new record IDs. It currently works on the original XML export, kept in commit `dcc7451`, so changes made since then are not included:

```bash
git worktree add ../confluence-export dcc7451
python ../confluence-export/tools/rescope.py --scope x_<code>_conflu --out <new folder>
```

Updating it to work on this SDK project is planned before the AIUX interface is built.

---

_Scope `x_2356682_conflu_0`. Confluence Cloud REST API v2._
