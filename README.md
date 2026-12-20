# SAP CAPM Projects (`sap_capproject`)

Open-source sample applications built with the [SAP Cloud Application Programming Model (CAP)](https://cap.cloud.sap/docs/).

## Projects

| Folder | Description |
| --- | --- |
| [`EMS/`](./EMS) | **Employee Management System** — OData V4 service with departments, employees, leave requests, approval workflow actions, promotions, department payroll summary, Fiori annotations, and automated integration tests. |
| [`my-bookshop/`](./my-bookshop) | Earlier CAP starter project demonstrating basic catalog modeling, validation, and dynamic read handlers. |

## Quick Start (`EMS`)

Prerequisites: Node.js 20+ (tested on Node.js 24) and npm.

```bash
cd EMS
npm ci
npm test
npm start
```

For live reload and the built-in Fiori preview while developing:

```bash
cd EMS
npm run watch
```

The `EmployeeService` OData V4 endpoint is served at `/api/ems`. See [`EMS/README.md`](./EMS/README.md) for the data model, endpoints, and example requests.

## License

MIT — see [`LICENSE`](./LICENSE).
