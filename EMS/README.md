# EMS — Employee Management System (SAP CAP)

An Employee Management System reference built with **SAP Cloud Application Programming Model (CAP) v9**, **SQLite**, **OData V4**, and **SAP Fiori Elements annotations**.

## Structure

```text
EMS/
├── app/annotations.cds          # Fiori Elements UI annotations
├── db/
│   ├── schema.cds               # Departments, Employees, LeaveRequests, AuditLogs entities
│   └── data/                    # Synthetic CSV seed data
├── srv/
│   ├── ems-service.cds          # OData V4 service contract (/api/ems) & RBAC rules
│   └── ems-service.js           # Validation, leave workflow, promote, audit & summary handlers
├── test/ems-service.test.js     # Integration & RBAC tests (node:test)
├── requests.http                # Ready-to-run REST Client requests
└── package.json
```

## Features

- **Data model** (`ems` namespace) with `cuid`, `managed`, and `Currency` aspects from `@sap/cds/common`.
- **Role-based access control (RBAC)** using CAP `@requires` / `@restrict`:
  - Any authenticated user can read `Departments`, `Employees`, and `LeaveRequests`, and submit/update pending leave requests.
  - `Manager` (or `HRAdmin`) can call `approve` / `decline` on `LeaveRequests` and read `departmentSummary()`.
  - `HRAdmin` can create/update/delete `Departments` and `Employees`, call `promote`, delete `LeaveRequests`, and read `AuditLogs`.
- **Transactional audit trail**: `AuditLogs` records `actor`, `action`, `entityName`, `entityId`, `details`, and `createdAt` for `EMPLOYEE_CREATED`, `EMPLOYEE_PROMOTED`, `LEAVE_APPROVED`, and `LEAVE_DECLINED`.
- **Employee validation**: email format check, positive salary enforcement, department existence check, and virtual `fullName` field.
- **Leave request workflow**: automatic inclusive `days` calculation, date range validation, overlap detection across `Pending`/`Approved` requests, protection against direct status patching, and `approve`/`decline` bound actions.
- **Promotions**: `promote(newRole, newSalary)` action rejecting terminated employees and pay cuts.
- **Payroll & headcount analytics**: `departmentSummary()` function returning headcount, active count, total payroll, budget, and remaining budget per department.
- **Fiori preview ready**: list report and object page annotations for `Departments`, `Employees`, `LeaveRequests`, and `AuditLogs`.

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

Open `http://localhost:4004` to browse the service index and Fiori preview (sign in with one of the mocked users above).

## Running Tests & Build

```bash
npm test
npm run build
```

## Example Requests

Ready-to-run requests are included in [`requests.http`](./requests.http) (works with VS Code REST Client / IntelliJ HTTP Client).

List employees:

```bash
curl -u employee:employee "http://localhost:4004/api/ems/Employees?\$orderby=employeeId"
```

Department summary (`Manager` or `HRAdmin`):

```bash
curl -u manager:manager "http://localhost:4004/api/ems/departmentSummary()"
```

Approve a pending leave request (`Manager` or `HRAdmin`):

```bash
curl -u manager:manager -X POST "http://localhost:4004/api/ems/LeaveRequests(33333333-3333-4333-8333-333333333301)/EmployeeService.approve" \
  -H "Content-Type: application/json" \
  -d '{"note":"Approved by manager"}'
```

Promote an employee (`HRAdmin`):

```bash
curl -u hr:hr -X POST "http://localhost:4004/api/ems/Employees(22222222-2222-4222-8222-222222222202)/EmployeeService.promote" \
  -H "Content-Type: application/json" \
  -d '{"newRole":"Staff Backend Engineer","newSalary":130000}'
```

Read audit logs (`HRAdmin`):

```bash
curl -u hr:hr "http://localhost:4004/api/ems/AuditLogs?\$orderby=createdAt%20desc"
```

## License

MIT
