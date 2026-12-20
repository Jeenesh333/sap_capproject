# EMS — Employee Management System (SAP CAP)

An Employee Management System built with **SAP Cloud Application Programming Model (CAP) v9**, **SQLite**, **OData V4**, and **SAP Fiori Elements annotations**.

## Structure

```text
EMS/
├── app/annotations.cds          # Fiori Elements UI annotations
├── db/
│   ├── schema.cds               # Departments, Employees, LeaveRequests entities
│   └── data/                    # Synthetic CSV seed data
├── srv/
│   ├── ems-service.cds          # OData V4 service contract (/api/ems)
│   └── ems-service.js           # Validation, leave workflow, promote & summary handlers
├── test/ems-service.test.js     # Integration tests (node:test)
└── package.json
```

## Features

- **Data model** (`ems` namespace) with `cuid`, `managed`, and `Currency` aspects from `@sap/cds/common`.
- **Employee management**: email format validation, positive salary enforcement, department existence check, and virtual `fullName` field.
- **Leave request workflow**: automatic inclusive `days` calculation, date range validation, overlap detection across `Pending`/`Approved` requests, protection against direct status patching, and `approve`/`decline` bound actions.
- **Promotions**: `promote(newRole, newSalary)` action rejecting terminated employees and pay cuts.
- **Payroll & headcount analytics**: `departmentSummary()` function returning headcount, active count, total payroll, budget, and remaining budget per department.
- **Fiori preview ready**: list report and object page annotations for `Departments`, `Employees`, and `LeaveRequests`.

## Getting Started

```bash
npm ci
npm start
```

Open `http://localhost:4004` to browse the service index and Fiori preview.

## Running Tests & Build

```bash
npm test
npm run build
```

## Example Requests

List employees:

```bash
curl "http://localhost:4004/api/ems/Employees?\$orderby=employeeId"
```

Department summary:

```bash
curl "http://localhost:4004/api/ems/departmentSummary()"
```

Approve a pending leave request:

```bash
curl -X POST "http://localhost:4004/api/ems/LeaveRequests(33333333-3333-4333-8333-333333333301)/EmployeeService.approve" \
  -H "Content-Type: application/json" \
  -d '{"note":"Approved by manager"}'
```

Promote an employee:

```bash
curl -X POST "http://localhost:4004/api/ems/Employees(22222222-2222-4222-8222-222222222202)/EmployeeService.promote" \
  -H "Content-Type: application/json" \
  -d '{"newRole":"Staff Backend Engineer","newSalary":130000}'
```

## Notes

- All CSV records use synthetic example data (`@example.com`).
- Authentication is left open for local development and evaluation; configure XSUAA/IAS or role annotations (`@requires`) before deploying to production.

## License

MIT
