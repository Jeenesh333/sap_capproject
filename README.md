# SAP CAPM Reference Projects (`sap_capproject`)

[![CI](https://github.com/Jeenesh333/sap_capproject/actions/workflows/ci.yml/badge.svg)](https://github.com/Jeenesh333/sap_capproject/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

An open-source reference repository built with the [SAP Cloud Application Programming Model (CAP)](https://cap.cloud.sap/docs/) demonstrating practical, reusable patterns for enterprise Node.js/OData V4 services.

## Projects

| Folder | Description |
| --- | --- |
| [`EMS/`](./EMS) | **Employee Management System** — CAP v9 reference service showing domain modeling, input validation, leave approval workflows, promotions, role-based access control (`@requires`/`@restrict`), transactional audit logging, department payroll summaries, Fiori annotations, `requests.http`, and automated `node:test` integration tests. |
| [`my-bookshop/`](./my-bookshop) | Earlier CAP starter project demonstrating basic catalog modeling, validation, and dynamic read handlers. |

## What `EMS` Demonstrates for SAP CAP Developers

- **Zero-extra-dependency integration testing** using Node's built-in `node:test` + `fetch` against an in-memory SQLite CAP server.
- **Role-based authorization (RBAC)** separating `Employee`, `Manager`, and `HRAdmin` access with `[development]` mocked users so anyone can clone and test `401`/`403`/`200` flows immediately.
- **Transactional audit trail** (`AuditLogs`) recording who created, promoted, approved, or declined records.
- **Domain workflow integrity**: automatic inclusive day calculation, overlap prevention, and protection against direct status patching.
- **Ready-to-use API exploration** via [`EMS/requests.http`](./EMS/requests.http) and Fiori preview annotations.

## Architecture (`EMS`)

```mermaid
flowchart LR
  Client["OData V4 Client / Fiori Preview / requests.http"] -->|Basic Auth in dev| Auth["CAP Auth (@requires / @restrict)"]
  Auth --> Service["EmployeeService (/api/ems)"]
  Service --> Validation["Validation & Workflow Handlers"]
  Service --> Audit["AuditLogger"]
  Validation --> DB[("SQLite (in-memory / local)")]
  Audit --> DB
```

## Quick Start (`EMS`)

Prerequisites: Node.js 20+ (tested on Node.js 24) and npm.

```bash
cd EMS
npm ci
npm test
npm run build
npm start
```

For live reload and the built-in Fiori preview while developing:

```bash
cd EMS
npm run watch
```

See [`EMS/README.md`](./EMS/README.md) for mocked development credentials, endpoints, and example `curl` commands.

## Contributing & Community

- [Contributing Guide](./CONTRIBUTING.md)
- [Code of Conduct](./CODE_OF_CONDUCT.md)
- [Security Policy](./SECURITY.md)
- [Changelog](./CHANGELOG.md)

## License

MIT — see [`LICENSE`](./LICENSE).
