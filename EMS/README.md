# EMS — Employee Management System (SAP CAP)

An Employee Management System reference built with **SAP Cloud Application Programming Model (CAP) v9**, **SQLite**, **OData V4**, **OpenAPI 3.0.2**, and **SAP Fiori Elements annotations**.

## Structure

```text
EMS/
├── app/
│   ├── index.html               # Zero-dependency interactive EMS web dashboard
│   └── annotations.cds          # Fiori Elements UI annotations
├── db/
│   ├── schema.cds               # Departments, Employees, LeaveRequests, AuditLogs entities
│   └── data/                    # Synthetic CSV seed data
├── docs/
│   └── EmployeeService.openapi3.json  # Generated OpenAPI 3.0.2 specification
├── srv/
│   ├── ems-service.cds          # OData V4 service contract (/api/ems) & RBAC rules
│   └── ems-service.js           # Validation, lifecycle, workflow, audit & analytics handlers
├── test/ems-service.test.js     # Integration, dashboard & RBAC tests (node:test)
├── requests.http                # Ready-to-run REST Client requests
└── package.json
```

## Features

- **Data model** (`ems` namespace) with `cuid`, `managed`, and `Currency` aspects from `@sap/cds/common`.
- **Interactive web dashboard** (`app/index.html`) served at `http://localhost:4004/` with dev-user switching, KPI summary cards, responsive tables, light-dismiss modal dialogs, and light/dark theme support.
- **Role-based access control (RBAC)** using CAP `@requires` / `@restrict`:
  - Any authenticated user can read `Departments`, `Employees`, and `LeaveRequests`, call `employeeLeaveBalance`, and submit/update pending leave requests.
  - `Manager` (or `HRAdmin`) can call `approve` / `decline` on `LeaveRequests`, read `departmentSummary()`, and call `upcomingLeaves`.
  - `HRAdmin` can create/update/delete `Departments` and `Employees`, call `promote`, `transfer`, and `terminate`, delete `LeaveRequests`, and read `AuditLogs`.
- **Employee lifecycle actions**:
  - `promote(newRole, newSalary)` — rejects terminated employees and pay cuts.
  - `transfer(newDepartment, reason)` — rejects terminated employees, missing departments, and same-department no-ops.
  - `terminate(reason)` — marks employee `Terminated` and automatically declines open `Pending` leave requests.
- **Leave request workflow**: automatic inclusive `days` calculation, date range validation, overlap detection across `Pending`/`Approved` requests, protection against direct status patching, and `approve`/`decline` bound actions.
- **Department integrity**: non-empty `code`/`name`, non-negative `budget`, and protection against deleting departments that still have active/on-leave employees.
- **HR analytics functions**:
  - `departmentSummary()` — headcount, active count, total salary, average salary, budget, remaining budget, and budget utilization %.
  - `employeeLeaveBalance(employeeId, year)` — annual allowance (20 days), approved days used, pending days, and remaining days.
  - `upcomingLeaves(daysAhead)` — approved leaves overlapping the next `1..365` days (default `30`).
- **Transactional audit trail**: `AuditLogs` records `EMPLOYEE_CREATED`, `EMPLOYEE_PROMOTED`, `EMPLOYEE_TRANSFERRED`, `EMPLOYEE_TERMINATED`, `LEAVE_APPROVED`, and `LEAVE_DECLINED`.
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

Open `http://localhost:4004` to use the web dashboard.

## Scripts

```bash
npm test      # Run node:test integration, RBAC & dashboard tests
npm run build # Build deployment artifacts into gen/
npm run openapi # Export OpenAPI 3.0.2 spec to docs/
npm run watch # Live reload dev server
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

# Transfer employee (HRAdmin)
curl -u hr:hr -X POST "http://localhost:4004/api/ems/Employees(22222222-2222-4222-8222-222222222202)/EmployeeService.transfer" \
  -H "Content-Type: application/json" \
  -d '{"newDepartment":"11111111-1111-4111-8111-111111111103","reason":"Rotation"}'

# Terminate employee (HRAdmin; auto-declines open pending leaves)
curl -u hr:hr -X POST "http://localhost:4004/api/ems/Employees(22222222-2222-4222-8222-222222222205)/EmployeeService.terminate" \
  -H "Content-Type: application/json" \
  -d '{"reason":"Contract completed"}'

# Read audit logs (HRAdmin)
curl -u hr:hr "http://localhost:4004/api/ems/AuditLogs?\$orderby=createdAt%20desc"
```

## License

MIT
