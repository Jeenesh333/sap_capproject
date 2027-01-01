# EMS — Employee Management System (SAP CAP)

An Employee Management System reference built with **SAP Cloud Application Programming Model (CAP) v9**, **SQLite**, **OData V4**, **OpenAPI 3.0.2**, **SAP Fiori Elements V4**, and **SAP BTP Cloud Foundry** deployment templates.

![EMS Web Dashboard](../docs/screenshots/ems-dashboard.png)

## Structure

```text
EMS/
├── _i18n/i18n.properties        # Service & Fiori action i18n labels
├── app/
│   ├── launchpad.html           # SAP Horizon-style Portal Launchpad tile hub
│   ├── index.html               # Zero-dependency EMS Operations Portal (SVG charts, Drafts, pagination, bulk CSV)
│   ├── annotations.cds          # Fiori Elements annotations (Criticality, ValueList, actions, Object Page)
│   └── employees/webapp/        # Runnable Fiori Elements V4 app (index.html, manifest.json, Component.js, i18n)
├── db/
│   ├── schema.cds               # Departments, Employees, LeaveRequests, AuditLogs entities
│   └── data/                    # Synthetic CSV seed data
├── docs/
│   └── EmployeeService.openapi3.json  # Generated OpenAPI 3.0.2 specification
├── mcp/
│   ├── server.js                # Zero-dependency stdio MCP server (Claude / Joule)
│   └── README.md                # MCP & Joule Studio integration setup
├── srv/
│   ├── lib/
│   │   ├── utils.js             # Shared date, math, email & ID helpers
│   │   ├── csv.js               # RFC 4180 CSV encoder with formula neutralization
│   │   ├── csv-import.js        # RFC 4180 CSV parser for bulk employee import
│   │   ├── org.js               # Org hierarchy cycle detection & depth-first tree builder
│   │   ├── conflicts.js         # Sweep-line department leave conflict detector
│   │   └── northwind.js         # Zero-dep Northwind OData V4 client (fetch + timeout + mock flag)
│   ├── server.js                # /health/ready DB probe & X-Correlation-ID middleware
│   ├── ems-service.cds          # OData V4 service contract (/api/ems), events & RBAC rules
│   └── ems-service.js           # Validation, lifecycle, workflow, events, audit & analytics handlers
├── test/
│   ├── lib.test.js              # Unit tests for utils.js & csv.js
│   ├── csv-import.test.js       # Unit tests for RFC 4180 CSV parser
│   ├── org.test.js              # Unit tests for cycle detection & org tree builder
│   ├── conflicts.test.js        # Unit tests for conflicts.js
│   ├── northwind.test.js        # Unit tests for northwind.js (mapping, 404, 502, timeout)
│   ├── btp-config.test.js       # Dynamic CDS role parity checks for xs-security.json & mta.yaml
│   ├── fiori-app.test.js        # Structure checks for Fiori Elements V4 manifest & Component
│   ├── mcp.test.js              # End-to-end stdio MCP server tests
│   └── ems-service.test.js      # Integration, events, /health/ready, dashboard & RBAC tests
├── mta.yaml                     # BTP Cloud Foundry MTA 3.2 deployment template
├── xs-security.json             # XSUAA scopes/role-templates matching CDS roles
├── requests.http                # Ready-to-run REST Client requests
└── package.json
```

## Features

- **Data model** (`ems` namespace) with `cuid`, `managed`, and `Currency` aspects from `@sap/cds/common`.
- **Northwind OData V4 remote mashup**: zero-dependency native `fetch` client (`srv/lib/northwind.js`) configured via `cds.requires.Northwind` in `package.json`. Exposes `externalEmployees()` (`Manager`/`HRAdmin`, with `alreadyImported` flag) and `importNorthwindEmployee(northwindId, department_ID, salary, email)` (`HRAdmin` only; validates salary/email/department, prevents duplicates with `409`, defaults email to synthetic `@example.com`, logs `EMPLOYEE_IMPORTED`). Returns HTTP `502` on upstream failure/timeout; set `NORTHWIND_MOCK=true` only for deterministic offline tests/CI.
- **Interactive web dashboard** (`app/index.html`) served at `http://localhost:4004/` with dev-user switching, KPI summary cards, employee search/department/status filtering, CSV export, leave balance lookup, lazy-loaded **External Directory (Northwind)** tab with `HRAdmin` import dialog, `Salary History` tab, responsive tables, light-dismiss modal dialogs, and light/dark theme support.
- **Role-based access control (RBAC)** using CAP `@requires` / `@restrict`:
  - Any authenticated user can read `Departments`, `Employees`, and `LeaveRequests`, call `employeeLeaveBalance`, submit/update pending leave requests, and `cancel` pending leaves.
  - `Manager` (or `HRAdmin`) can call `approve` / `decline` on `LeaveRequests`, read `departmentSummary()`, call `upcomingLeaves` and `leaveConflictsSummary`, and export employee CSV (`exportEmployeesCsv()`).
  - `HRAdmin` can create/update/delete `Departments` and `Employees`, call `promote`, `transfer`, and `terminate`, delete `LeaveRequests`, and read `AuditLogs` and `SalaryHistory`.
- **Employee lifecycle actions**:
  - `promote(newRole, newSalary)` — rejects terminated employees and pay cuts.
  - `transfer(newDepartment, reason)` — rejects terminated employees, missing departments, and same-department no-ops.
  - `terminate(reason)` — marks employee `Terminated` and automatically declines open `Pending` leave requests.
- **Leave request workflow**: automatic inclusive `days` calculation, date range validation, overlap detection across `Pending`/`Approved` requests, 20-day annual leave allowance enforcement (`CREATE`/`UPDATE`), protection against direct status patching, and `approve`/`decline`/`cancel` bound actions.
- **Department integrity**: non-empty `code`/`name`, non-negative `budget`, and protection against deleting departments that still have active/on-leave employees.
- **HR analytics & exports**:
  - `departmentSummary()` — headcount, active count, total salary, average salary, budget, remaining budget, and budget utilization %.
  - `employeeLeaveBalance(employeeId, year)` — annual allowance (20 days), approved days used, pending days, and remaining days.
  - `upcomingLeaves(daysAhead)` — approved leaves overlapping the next `1..365` days (default `30`).
  - `leaveConflictsSummary(daysAhead)` — contiguous overlapping `Pending`/`Approved` absence windows across 2+ non-terminated employees in the same department, flagged `High` or `Medium` severity.
  - `exportEmployeesCsv()` — RFC 4180 CSV export with spreadsheet formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`).
- **MCP server & Joule Studio integration**: run `npm run mcp` ([`mcp/README.md`](./mcp/README.md)) to expose live `get_leave_conflicts`, `get_department_summary`, and `get_leave_balance` tools to Claude Desktop / Claude Code over stdio, or import the OpenAPI spec into SAP Joule Studio Actions.
- **BTP Cloud Foundry template**: [`xs-security.json`](./xs-security.json) and [`mta.yaml`](./mta.yaml) map `Employee`, `Manager`, and `HRAdmin` scopes/role-templates/role-collections to an XSUAA + HANA HDI container layout. *Template only—not tested against a live BTP subaccount.* Before deploying to BTP: install `@cap-js/hana` and `@sap/xssec`, remove or move synthetic seed CSVs out of `db/data/`, and suffix the subaccount-global role-collection names (`EMS_Employee`, `EMS_Manager`, `EMS_HRAdmin`) if deploying to more than one space in the same subaccount.
- **Transactional audit trail & compensation history**: `AuditLogs` records `EMPLOYEE_CREATED`, `EMPLOYEE_PROMOTED`, `EMPLOYEE_TRANSFERRED`, `EMPLOYEE_TERMINATED`, `LEAVE_APPROVED`, `LEAVE_DECLINED`, and `LEAVE_CANCELLED`; `SalaryHistory` stores structured role/salary diffs and `%` changes from every `promote` action.
- **Domain events & observability**: typed `EmployeePromoted` and `LeaveStatusChanged` events emitted after conditional DB updates (Event Mesh-ready), custom `/health/ready` DB readiness probe (complementing CAP's built-in `/health`), and safe `X-Correlation-ID` response tracing in [`srv/server.js`](./srv/server.js).
- **Fiori Elements V4 app & annotations**: native CDS `statusCriticality`, `isActiveForAction`, and `isPendingAction` columns wired to `UI.Criticality` and `Core.OperationAvailable`, `@Measures.ISOCurrency: currency_code` on `salary`/`budget`, `@UI.Hidden` technical fields, `Common.Text`/`TextArrangement`, `Common.ValueList`, `UI.HeaderFacets`/`DataPoint`, `UI.DataFieldForAction`, Object Page facets for `Departments`/`Employees`/`LeaveRequests` (using `@UI.LineItem #EmployeeLeaves`), full `_i18n/i18n.properties` labels, and a runnable SAPUI5 `sap_horizon` app at [`app/employees/webapp/index.html`](./app/employees/webapp/index.html).
- **OpenAPI 3.0.2 export**: regenerate [`docs/EmployeeService.openapi3.json`](./docs/EmployeeService.openapi3.json) with `npm run openapi`.

## Mocked Development Users

For local development and testing (`[development]` profile only in `package.json`):

| Username | Password | Roles |
| --- | --- | --- |
| `hr` | `hr` | `HRAdmin`, `Manager` |
| `manager` | `manager` | `Manager` |
| `employee` | `employee` | `Employee` |

> **Production notice:** Configure SAP XSUAA, SAP Cloud Identity Services (IAS), or another production identity provider before deploying. See [`SECURITY.md`](../SECURITY.md).

## Getting Started

```bash
npm ci
npm start
```

Open `http://localhost:4004` to use the EMS Operations Portal, `http://localhost:4004/launchpad.html` for the **Portal Launchpad** tile hub, or `http://localhost:4004/employees/webapp/index.html` for the **SAP Fiori Elements V4** multi-entity app (`Employees`, `Departments`, `LeaveRequests`, draft-enabled `PerformanceReviews`). Note that Fiori Elements requires internet access to load SAPUI5 `1.120.21` from `ui5.sap.com`; if your browser doesn't prompt on XHR `$metadata`, visit `http://localhost:4004/api/ems/$metadata` once first and sign in with `hr` / `hr`.

> **ETag concurrency:** `Departments`, `Employees`, and `LeaveRequests` enforce `@odata.etag` on `modifiedAt`. Pass `If-Match: "<etag>"` (from the `ETag` response header or `@odata.etag` field) on `PATCH`, `DELETE`, and bound actions (`428` if missing, `412` if stale). See [`docs/interview-guide.md`](../docs/interview-guide.md) for trade-offs.

## Scripts

```bash
npm test      # Run node:test integration, RBAC & dashboard tests
npm run build # Build deployment artifacts into gen/
npm run openapi # Export OpenAPI 3.0.2 spec to docs/
npm run mcp     # Start stdio MCP server against EMS_BASE_URL
npm run watch   # Live reload dev server
```

## Example Requests

Ready-to-run requests are included in [`requests.http`](./requests.http) (works with VS Code REST Client / IntelliJ HTTP Client).

```bash
# List employees
curl -u employee:employee "http://localhost:4004/api/ems/Employees?\$orderby=employeeId"

# Annual leave balance
curl -u employee:employee "http://localhost:4004/api/ems/employeeLeaveBalance(employeeId='EMP-1002',year=2026)"

# Department summary with average salary & utilization %
curl -u manager:manager "http://localhost:4004/api/ems/departmentSummary()"

# Upcoming approved leaves (next 30 days)
curl -u manager:manager "http://localhost:4004/api/ems/upcomingLeaves(daysAhead=30)"

# Transfer employee (HRAdmin; pass ETag from GET response header or @odata.etag)
curl -u hr:hr -X POST "http://localhost:4004/api/ems/Employees(22222222-2222-4222-8222-222222222202)/EmployeeService.transfer" \
  -H "Content-Type: application/json" \
  -H 'If-Match: "<etag>"' \
  -d '{"newDepartment":"11111111-1111-4111-8111-111111111103","reason":"Rotation"}'

# Terminate employee (HRAdmin; auto-declines open pending leaves & reassigns direct reports)
curl -u hr:hr -X POST "http://localhost:4004/api/ems/Employees(22222222-2222-4222-8222-222222222205)/EmployeeService.terminate" \
  -H "Content-Type: application/json" \
  -H 'If-Match: "<etag>"' \
  -d '{"reason":"Contract completed"}'

# Read audit logs (HRAdmin)
curl -u hr:hr "http://localhost:4004/api/ems/AuditLogs?\$orderby=createdAt%20desc"
```

## License

MIT
