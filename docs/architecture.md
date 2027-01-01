# Architecture & Design Decisions (`EMS`)

This document summarizes the architecture of `EMS` (Employee Management System) on **SAP Cloud Application Programming Model (CAP) v9**, **SAP Fiori Elements V4**, and **SAP BTP Cloud Foundry**.

> **Note:** Local development runs on SQLite (in-memory) with mocked basic auth. The BTP Cloud Foundry files (`xs-security.json`, `mta.yaml`) are deployment-ready templates—not yet deployed against a live BTP subaccount.

## Reference BTP Architecture

```mermaid
flowchart LR
  subgraph Client["Clients"]
    Dash["EMS Operations Portal\n(EMS/app/index.html)"]
    Hub["Portal Launchpad\n(EMS/app/launchpad.html)"]
    FE["Fiori Elements V4 Multi-App\n(Employees, Depts, Leaves, Reviews)"]
    MCP["Claude / MCP Client\n(EMS/mcp/server.js)"]
    Joule["SAP Joule Studio Actions\n(OpenAPI 3.0.2)"]
  end

  subgraph BTP["SAP BTP Cloud Foundry"]
    XSUAA["XSUAA\n(xs-security.json)"]
    CAP["EMS CAP Service\n(/api/ems, /health/ready)"]
    Events["Domain Events\n(EmployeePromoted,\nLeaveStatusChanged)"]
    HANA[("SAP HANA Cloud HDI\n(prod) / SQLite (dev)")]
    Mesh["SAP Event Mesh\n(prod binding)"]
  end

  Dash -->|Basic Auth dev / JWT prod| XSUAA
  FE -->|OData V4| XSUAA
  MCP -->|stdio -> HTTP| XSUAA
  Joule -->|OpenAPI 3.0.2| XSUAA
  XSUAA --> CAP
  CAP --> HANA
  CAP --> Events
  Events -.->|production binding| Mesh
  CAP -->|HTTPS / optional BTP Destination| NW["Northwind OData V4\n(services.odata.org)"]
```

## Key Engineering Decisions

| Decision | Why | Trade-off / Production Upgrade |
| --- | --- | --- |
| **Conditional `UPDATE ... WHERE` guards** (`transitionLeave`, `promote`, `transfer`, `terminate`) | Prevents TOCTOU races (e.g., concurrent `approve` + `cancel`, or `promote` + `terminate`) without external lock managers. | On HANA/Postgres, pair `validateLeaveRequest` overlap/allowance checks with row-level locking on the parent `Employees` row for strict multi-node isolation. |
| **Typed domain events (`EmployeePromoted`, `LeaveStatusChanged`)** | Decouples state transitions from downstream notifications/integrations; testable in-process with `srv.on(...)`. | Bind SAP Event Mesh (`@sap/cds` messaging config) when deploying to BTP. |
| **Custom `/health/ready` + `X-Correlation-ID` in `srv/server.js`** | Complements CAP's built-in `/health` liveness probe with a portable CQN DB readiness check (`SELECT.one.from('ems.Departments').columns('ID')`) for Cloud Foundry HTTP health checks and safe request tracing (regex-validated header echo or UUID fallback). | Emit structured JSON logs to SAP Cloud Logging in production. |
| **Zero-dep Northwind OData V4 mashup (`srv/lib/northwind.js`)** | Keeps local SQLite as primary system of record while adding a live read-only external directory (`externalEmployees`) and `HRAdmin` import (`importNorthwindEmployee`). Uses native `fetch` with explicit `NORTHWIND_MOCK=true` test mode and honest `502` errors (no silent fake fallback). | Swap direct URL for an SAP BTP Destination (commented template in `mta.yaml`) + `@sap-cloud-sdk/http-client` in production. |
| **Draft Handling (`PerformanceReviews`) vs. Active ETag (`Employees`, `Departments`, `LeaveRequests`)** | Showcases both CAP authoring patterns side-by-side: multi-step `@odata.draft.enabled` review workflows vs. command-oriented active entities protected by `@odata.etag` (`428`/`412`). | Enable `If-Match` handling across all external integrations; keep draft cleanup jobs scheduled in production. |
| **Org Hierarchy & Bulk CSV Import (`srv/lib/org.js`, `srv/lib/csv-import.js`)** | Cycle-safe manager self-association with direct-report reassignment on `terminate`, flat depth-first `orgChart()` for clean OData V4 serialization, and partial-success RFC 4180 batch import capped at 200 rows. | Move very large imports (10k+ rows) to an async background queue with job-status polling. |
| **Fiori Elements V4 app + rich annotations** | Demonstrates native CDS `statusCriticality` and `isActiveForAction`/`isPendingAction` expressions wired to `UI.Criticality` and `Core.OperationAvailable`, `@Measures.ISOCurrency`, `@UI.Hidden`, `Common.Text`/`TextArrangement`, `Common.ValueList`, `UI.HeaderFacets`/`DataPoint`, `UI.DataFieldForAction`, Object Page facets (`leaveRequests/@UI.LineItem#EmployeeLeaves`, `employees/@UI.LineItem`), full `i18n`, and a runnable SAPUI5 `sap_horizon` app at `EMS/app/employees/webapp/index.html`. | Add `@sap/ux-fiori-tools` / UI5 build tooling if packaging an HTML5 App Repository UI module inside `mta.yaml`. |
| **Deterministic conflict sweep-line + stdio MCP server** | Delivers real department-level overlap risk analysis (`leaveConflictsSummary`) and a live MCP tool wrapper with zero API keys, zero fake AI prose, and zero extra npm dependencies. | Add an optional SAP AI Core / LLM summarization layer only when an API key and budget are configured. |
| **RFC 4180 CSV export with formula neutralization** | Protects HR spreadsheet downloads from formula injection (`=`, `+`, `-`, `@`, leading whitespace/newlines). | Audit bulk exports in `AuditLogs` if compliance requires read-access logging. |

## Verification Strategy

- **Unit tests** (`test/lib.test.js`, `test/conflicts.test.js`, `test/org.test.js`, `test/csv-import.test.js`, `test/northwind.test.js`) — pure helper edge cases (leap days, rounding, formula injection, sweep-line interval splitting, cycle detection, RFC 4180 CSV parsing, Northwind mapping/404/502/timeout).
- **Contract / config tests** (`test/btp-config.test.js`, `test/fiori-app.test.js`) — dynamically extracts CDS roles and verifies `xs-security.json` cross-references, `mta.yaml` probes, and `manifest.json` routing.
- **Integration & RBAC tests** (`test/ems-service.test.js`) — full HTTP/OData V4 tests covering `401`/`403`/`400`/`409`/`200`, virtual `statusCriticality`, domain events, `/health/ready`, `X-Correlation-ID`, audit trail, `SalaryHistory`, and CSV export.
- **End-to-end MCP tests** (`test/mcp.test.js`) — spawns `node mcp/server.js` over stdio against a live in-memory CAP server and checks JSON-RPC framing (`-32700`, `-32600`, `-32601`, `-32602`), notification silence, OData quote escaping, and tool responses.
