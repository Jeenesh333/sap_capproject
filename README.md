# SAP CAPM Reference Projects (`sap_capproject`)

[![CI](https://github.com/Jeenesh333/sap_capproject/actions/workflows/ci.yml/badge.svg)](https://github.com/Jeenesh333/sap_capproject/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

An open-source reference repository built with the [SAP Cloud Application Programming Model (CAP)](https://cap.cloud.sap/docs/) demonstrating practical, reusable patterns for enterprise Node.js/OData V4 services, SAP BTP Cloud Foundry deployment templates, and Claude / Joule Studio integration.

![EMS Web Dashboard](./docs/screenshots/ems-dashboard.png)

## Projects

| Folder | Description |
| --- | --- |
| [`EMS/`](./EMS) | **Employee Management System** — CAP v9 reference service with departments, employees, lifecycle actions (`promote`, `transfer`, `terminate`), leave workflows (`approve`, `decline`, `cancel`, 20-day annual allowance), typed domain events (`EmployeePromoted`, `LeaveStatusChanged`), `/health/ready` probe + `X-Correlation-ID`, RBAC (`@requires`/`@restrict`), transactional audit logs, `SalaryHistory`, HR analytics (`departmentSummary`, `employeeLeaveBalance`, `upcomingLeaves`, `leaveConflictsSummary`), formula-safe CSV export, a read-only Northwind OData V4 directory mashup with `HRAdmin` import (`externalEmployees`, `importNorthwindEmployee`), a stdio MCP server ([`EMS/mcp/`](./EMS/mcp)), BTP Cloud Foundry templates (`xs-security.json`, `mta.yaml`), a runnable Fiori Elements V4 app (`EMS/app/employees/webapp/index.html`), an OpenAPI 3.0.2 spec, a zero-dependency web dashboard, `requests.http`, and automated `node:test` unit + integration + MCP tests. |
| [`my-bookshop/`](./my-bookshop) | Earlier CAP starter project demonstrating basic catalog modeling, input validation, rounded overstock pricing, and unit tests. |

## What `EMS` Demonstrates for SAP CAP Developers

- **Full employee lifecycle**: create, validate, promote, transfer across departments, and terminate (with automatic rejection of open pending leaves).
- **Role-based authorization (RBAC)**: separates `Employee`, `Manager`, and `HRAdmin` access with `[development]` mocked users so anyone can clone and test `401`/`403`/`200` flows immediately.
- **Transactional audit trail & compensation history**: `AuditLogs` records actor, action, entity, and details for employee creation, promotions, transfers, terminations, and leave decisions; `SalaryHistory` stores structured role/salary diffs and `%` changes.
- **Leave workflows & HR analytics**: overlap detection, 20-day annual leave allowance enforcement, authenticated `cancel` (ownership checks deferred until real IdP mapping replaces mocked dev auth), status-patch blocking, annual leave balances, upcoming leave forecasts, average salary, department budget utilization, and formula-injection-safe CSV export.
- **Zero-dependency dashboard & OpenAPI**: visit `http://localhost:4004/` for an interactive HTML dashboard or open [`EMS/docs/EmployeeService.openapi3.json`](./EMS/docs/EmployeeService.openapi3.json).
- **AI / Joule / MCP integration**: deterministic department leave-conflict analyzer (`leaveConflictsSummary`) wrapped by a zero-dependency stdio MCP server ([`EMS/mcp/server.js`](./EMS/mcp/server.js)) for Claude Desktop / Claude Code, plus OpenAPI 3.0.2 metadata ready for SAP Joule Studio Actions.
- **BTP Cloud Foundry deployment template & observability**: [`EMS/xs-security.json`](./EMS/xs-security.json), [`EMS/mta.yaml`](./EMS/mta.yaml) (HTTP health check on `/health/ready`), `X-Correlation-ID` tracing in [`EMS/srv/server.js`](./EMS/srv/server.js), and typed domain events ready for SAP Event Mesh (*template only—untested on a live BTP subaccount*).
- **Fiori Elements V4 readiness**: rich CDS annotations (`UI.Criticality`, `Core.OperationAvailable`, `Measures.ISOCurrency`, `UI.Hidden`, `Common.Text`, `Common.ValueList`, `UI.HeaderFacets`, `UI.DataFieldForAction`, Object Page facets for `Departments`/`Employees`/`LeaveRequests`, full `i18n`) plus a runnable Fiori Elements V4 app at [`EMS/app/employees/webapp/index.html`](./EMS/app/employees/webapp/index.html) (`sap_horizon` theme).
- **External OData V4 mashup (Northwind)**: zero-dependency `fetch` client (`EMS/srv/lib/northwind.js`) exposes a read-only `externalEmployees()` directory (`Manager`/`HRAdmin`) and `HRAdmin` `importNorthwindEmployee` workflow with duplicate checks, synthetic `@example.com` email fallback, `NORTHWIND_MOCK=true` offline test mode, and explicit `502` errors when live Northwind is unreachable.
- **Zero-extra-dependency testing**: `node:test` covering pure utils, CSV formula escaping, sweep-line conflicts, Northwind client, dynamic BTP role/scope parity, Fiori descriptor checks, live HTTP/OData V4 + domain event integration tests, and spawned stdio MCP tests.

See [`docs/architecture.md`](./docs/architecture.md) for the BTP reference architecture diagram and design trade-offs.

## Architecture (`EMS`)

```mermaid
flowchart LR
  UI["Web Dashboard (app/index.html) / Fiori Preview / requests.http"] -->|Basic Auth in dev| Auth["CAP Auth (@requires / @restrict)"]
  Auth --> Service["EmployeeService (/api/ems)"]
  Service --> Validation["Validation & Lifecycle Handlers"]
  Service --> Analytics["HR Analytics Functions"]
  Service --> Audit["AuditLogger"]
  Validation --> DB[("SQLite (in-memory / local)")]
  Analytics --> DB
  Audit --> DB
```

## Quick Start (`EMS`)

Prerequisites: Node.js 20+ (tested on Node.js 24) and npm.

```bash
cd EMS
npm ci
npm test
npm run build
npm run openapi
npm start
```

Open `http://localhost:4004` to use the interactive EMS dashboard (switch between `hr`, `manager`, and `employee` dev users right in the header).

See [`EMS/README.md`](./EMS/README.md) for mocked development credentials, endpoints, and example `curl` commands.

## Contributing & Community

- [Contributing Guide](./CONTRIBUTING.md)
- [Code of Conduct](./CODE_OF_CONDUCT.md)
- [Security Policy](./SECURITY.md)
- [Changelog](./CHANGELOG.md)

## License

MIT — see [`LICENSE`](./LICENSE).
