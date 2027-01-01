# SAP CAP, Fiori Elements & BTP Interview Guide (`EMS v2.0.0`)

Use this guide to walk interviewers through concrete, live code in `EMS/` — every answer maps directly to a file, design trade-off, and test in this repository.

## 1. Architecture & Request Lifecycle
- **Q: Walk me through how you structured this SAP CAP application.**
  - Clean separation across **DB** (`EMS/db/schema.cds`), **Service Contract** (`EMS/srv/ems-service.cds`), **Handlers** (`EMS/srv/ems-service.js`), **Pure Domain Libraries** (`EMS/srv/lib/{utils,csv,csv-import,conflicts,org,northwind}.js`), **Server Bootstrap** (`EMS/srv/server.js`), **UI** (`EMS/app/{launchpad.html,index.html,annotations.cds,employees/webapp/}`), and **AI/MCP Wrapper** (`EMS/mcp/server.js`).
  - Extracting pure helpers (`conflicts.js`, `org.js`, `csv.js`, `csv-import.js`, `northwind.js`) keeps business algorithms unit-testable in milliseconds without booting CAP.

## 2. Draft Handling vs. Optimistic Concurrency (ETag)
- **Q: When do you use `@odata.draft.enabled` vs. direct active entities with ETags?**
  - **Draft Handling (`PerformanceReviews`):** Ideal for multi-step authoring (save partial work without failing mandatory submit rules, edit across sessions, activate via `draftActivate`). `before('CREATE'|'UPDATE')` validates format; `before('SAVE')` validates cross-entity integrity on activation; `on('submit')` enforces business completion (`rating` 1–5 + non-empty `summary`).
  - **Active Entities + ETag (`Employees`, `Departments`, `LeaveRequests`):** Ideal for transactional records and command actions (`promote`, `transfer`, `terminate`, `approve`). `@odata.etag` on `modifiedAt` makes CAP emit `ETag` headers and return **`428 Precondition Required`** when `If-Match` is omitted or **`412 Precondition Failed`** when stale.

## 3. Concurrency & Race-Condition Safety
- **Q: How do you prevent double-approvals or promote-after-terminate races?**
  - **Two layers:** OData `@odata.etag` (`428`/`412`) for client-side stale reads, **plus** conditional SQL `UPDATE ... WHERE` guards in `transitionLeave`, `promote`, `transfer`, `terminate`, `submit`, and `complete` (checking `affected === 0` → `409 Conflict`).
  - For bulk/import uniqueness (`importNorthwindEmployee`, `importEmployeesCsv`), database unique constraints (`@assert.unique`) act as the final backstop — verified by concurrent `Promise.all` tests asserting `[200, 409]`.

## 4. Security, RBAC & Data Safety
- **Q: How is authorization enforced locally vs. on SAP BTP?**
  - Declarative `@requires` / `@restrict` rules in `ems-service.cds` separate `Employee`, `Manager`, and `HRAdmin` — tested with `401` (unauthenticated) and `403` (wrong role) integration tests.
  - Local `[development]` uses mocked Basic Auth in `EMS/package.json`; production swaps to **XSUAA** using `EMS/xs-security.json` (verified dynamically against compiled CSN roles in `EMS/test/btp-config.test.js`).
  - **Spreadsheet formula injection defense:** `EMS/srv/lib/csv.js` escapes leading `=`, `+`, `-`, `@`, `\t`, `\r` (including after leading whitespace/newlines) in exported CSVs.
  - **XSS safety:** Both `EMS/app/index.html` and `EMS/app/launchpad.html` render all dynamic and external Northwind strings with `document.createElement` / `.textContent` (zero `innerHTML`).
  - **Safe correlation tracing:** `EMS/srv/server.js` validates incoming `X-Correlation-ID` headers against a strict allowlist regex before echoing (otherwise generates a UUID), preventing header injection / log spoofing.

## 5. Data Modeling & Graph Algorithms
- **Q: How do you prevent circular manager hierarchies in HR data?**
  - Self-referential `manager : Association to Employees` with inverse `directReports`.
  - `wouldCreateCycle()` in `EMS/srv/lib/org.js` walks up the manager chain using a `visited` set (preventing infinite loops even if legacy data already had a cycle), rejecting self-management (`400`) and cycles (`409`).
  - Terminating a middle manager automatically re-parents active direct reports to the terminated manager's own manager (or `null`) and records the count in `AuditLogs`.
  - `buildOrgTree()` computes depth-first order, `directReportCount`, and `totalTeamSize` cleanly as a flat array so OData V4 avoids recursive schema issues.

## 6. Batch Processing & External Service Mashups
- **Q: How did you handle bulk CSV import without hiding bad rows?**
  - `EMS/srv/lib/csv-import.js` implements a dependency-free RFC 4180 parser (quoted commas, escaped `""`, BOM, CRLF/LF, 200-row safety cap).
  - `importEmployeesCsv` uses **partial-success semantics**: validates every row (field bounds, ISO dates, department code lookup, DB + intra-batch duplicates), inserts valid rows, records `BULK_IMPORTED` audit entry, and returns `{ totalRows, importedCount, skippedCount, errors }`.
- **Q: How do you integrate external OData (Northwind) without breaking offline tests?**
  - `EMS/srv/lib/northwind.js` calls live Northwind OData V4 via native `fetch` with `AbortController` timeout and strict ID/length validation.
  - **No silent fake fallback:** upstream failures return honest HTTP **`502`**. Deterministic fixtures activate *only* when `NORTHWIND_MOCK=true` (used by CI/tests).
  - In BTP production, swap the direct URL for an **SAP BTP Destination** (`ems-destination` commented template in `EMS/mta.yaml`) + `@sap-cloud-sdk/http-client`.

## 7. Fiori Elements V4 & Annotations
- **Q: What Fiori Elements patterns does this app demonstrate?**
  - Multi-entity routing (`Employees`, `Departments`, `LeaveRequests`, `PerformanceReviews`) in `manifest.json` plus a Launchpad hub (`EMS/app/launchpad.html`).
  - Native CDS `case` expressions driving `UI.Criticality` (`statusCriticality`) and `Core.OperationAvailable` (`isActiveForAction`, `isPendingAction`, `isDraftAction`, `isSubmittedAction`).
  - `@Measures.ISOCurrency`, `@UI.Hidden`, `Common.Text` + `TextArrangement`, `Common.ValueList`, Object Page facets (`@UI.LineItem #EmployeeLeaves`), element-level `@title` labels, and `i18n` parity verified directly against compiled **EDMX V4** in `EMS/test/fiori-app.test.js`.

## 8. Event-Driven Architecture, Observability & AI/MCP
- **Domain Events:** `EmployeePromoted`, `LeaveStatusChanged`, and `ReviewCompleted` are emitted via `req.on('succeeded', ...)` *only after commit* — failed rollbacks never emit phantom events (tested!). Ready to bind to **SAP Event Mesh**.
- **Health Checks:** Complements CAP's `/health` with a HANA-portable CQN readiness check at `/health/ready` wired into `mta.yaml`.
- **AI / Joule / MCP:** Deterministic sweep-line overlap analyzer (`leaveConflictsSummary`) exposed via a zero-dependency stdio MCP server (`EMS/mcp/server.js`) and OpenAPI 3.0.2 metadata (`EMS/docs/EmployeeService.openapi3.json`) for SAP Joule Studio Actions.

## 9. Testing Strategy & Production Scaling
- **Pyramid:** Fast unit tests (`lib`, `conflicts`, `org`, `csv-import`, `northwind`) → contract/config parity tests (`btp-config`, `fiori-app`) → live HTTP/OData integration + RBAC + ETag + Draft + event tests (`ems-service`) → spawned stdio JSON-RPC MCP tests (`mcp`).
- **Next steps to scale on SAP BTP:**
  1. Replace SQLite with **SAP HANA Cloud** (`@cap-js/hana`) and mocked auth with **XSUAA / IAS** (`@sap/xssec`).
  2. Bind **SAP Event Mesh** for async notifications and **SAP Cloud Logging** for structured JSON logs using `X-Correlation-ID`.
  3. Add ownership row-level filtering (`where: { 'employee.email': '$user.id' }`) once real IdP identities replace mocked dev users.
  4. Package the UI with UI5 tooling into **HTML5 Application Repository** + **SAP Build Work Zone**.
  5. Add **row-level locking** on parent `Employees` rows for multi-node leave allowance checks under high concurrency.
