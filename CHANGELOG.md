# Changelog

All notable changes to this repository are documented in this file.

## [1.1.0] - 2026-12-20

### Added
- Role-based access control (`@requires` / `@restrict`) for `HRAdmin`, `Manager`, and `Employee` roles in `EmployeeService`, with `[development]` mocked users in `EMS/package.json`.
- Read-only `AuditLogs` entity (`HRAdmin` only) automatically recording `EMPLOYEE_CREATED`, `EMPLOYEE_PROMOTED`, `LEAVE_APPROVED`, and `LEAVE_DECLINED` events.
- Ready-to-run HTTP request collection (`EMS/requests.http`) and `AuditLogs` Fiori annotations.
- Open-source community health files: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue/PR templates, and Dependabot configuration.

### Security
- Updated transitive dependencies via `npm audit fix` (`0 vulnerabilities`).

### Changed
- Expanded `EMS/test/ems-service.test.js` to cover 401/403 authorization checks and audit log verification.

## [1.0.0] - 2026-12-20

### Added
- Initial `EMS` SAP CAP v9 project with `Departments`, `Employees`, and `LeaveRequests` schema, synthetic seed data, OData V4 service (`/api/ems`), `approve` / `decline` / `promote` actions, `departmentSummary()` function, Fiori annotations, integration tests, MIT `LICENSE`, and GitHub Actions CI.
