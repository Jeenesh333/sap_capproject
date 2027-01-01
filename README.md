# SAP CAPM Reference Projects (`sap_capproject`)

[![CI](https://github.com/Jeenesh333/sap_capproject/actions/workflows/ci.yml/badge.svg)](https://github.com/Jeenesh333/sap_capproject/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

An open-source reference repository built with the [SAP Cloud Application Programming Model (CAP)](https://cap.cloud.sap/docs/) demonstrating practical, reusable patterns for enterprise Node.js/OData V4 services, SAP BTP Cloud Foundry deployment templates, and Claude / Joule Studio integration.

![EMS Portal Launchpad](./docs/screenshots/ems-launchpad.png)

![EMS Analytics & Leave Conflicts](./docs/screenshots/ems-analytics.png)

## Projects

| Folder | Description |
| --- | --- |
| [`EMS/`](./EMS) | **Employee Management System (v2.0.0)** — Full-fledged CAP v9 portal featuring org hierarchy (`orgChart`, cycle checks, report reassignment), CAP draft-enabled `PerformanceReviews` (`@odata.draft.enabled`, `ReviewCompleted`), ETag optimistic concurrency (`428`/`412`), bulk RFC 4180 CSV import, server-side pagination, lifecycle actions (`promote`, `transfer`, `terminate`), leave workflows (`approve`, `decline`, `cancel`, 20-day allowance), RBAC, `AuditLogs`, `SalaryHistory`, HR analytics + pure SVG charts, Northwind OData V4 mashup, stdio MCP server ([`EMS/mcp/`](./EMS/mcp)), BTP CF templates (`xs-security.json`, `mta.yaml`), multi-entity Fiori Elements V4 app + Launchpad hub, OpenAPI 3.0.2, and [`docs/interview-guide.md`](./docs/interview-guide.md). |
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

See [`docs/architecture.md`](./docs/architecture.md) for the BTP reference architecture diagram and [`docs/interview-guide.md`](./docs/interview-guide.md) for interview talking points mapped directly to code.

## Architecture (`EMS`)

```mermaid
flowchart LR
  Hub["Portal Launchpad (launchpad.html)"] --> Portal["EMS Portal (app/index.html)"]
  Hub --> FE["Fiori Elements V4 (Employees, Depts, Leaves, Reviews)"]
  MCP["MCP Server (EMS/mcp/server.js)"] -->|stdio -> HTTP| Auth
  Portal -->|Basic Auth dev / ETag If-Match| Auth["CAP Auth (@requires / @restrict / XSUAA)"]
  FE -->|OData V4| Auth
  Auth --> Service["EmployeeService (/api/ems)"]
  Service --> Core["Org Chart, Draft Reviews, Bulk CSV, Analytics & Audit"]
  Service --> NW["Northwind OData V4 Mashup"]
  Core --> DB[("SQLite (dev) / HANA Cloud (prod)")]
  Core -.->|post-commit events| Mesh["SAP Event Mesh (prod)"]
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
