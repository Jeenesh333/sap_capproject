# Changelog

All notable changes to this repository are documented in this file.

## [2.1.0] - 2027-01-02

### Added
- `EMS`: Live **Northwind Customers** partner directory (`externalCustomers(top, skip, search)`) with search and pagination (`91` live records from `services.odata.org`), plus idempotent **`HRAdmin` `syncNorthwindEmployees`** one-click batch sync (`NORTHWIND_BULK_SYNC` audit entry).
- `EMS`: Live Northwind connection status card on **Analytics & Conflicts** (non-blocking, honest `Offline` badge if unreachable).
- `EMS`: Full **UI/UX redesign** (`EMS/app/index.html`, `EMS/app/launchpad.html`): 224px persistent sidebar rail with inline SVG icons, translucent sticky top bar, Light/Dark theme toggle, initials avatars, budget utilization progress bars, toast notifications, and **Apple-inspired fluid interactions** (spring-animated active sidebar pill, drag-to-dismiss Employee Inspector slide-over sheet with momentum projection & rubber-banding, trigger-anchored dialogs, and `⌘K`/`Ctrl+K` Quick jump palette with single-`Escape` close).
- `EMS`: Vercel Web Interface Guidelines & accessibility polish (`theme-color` meta tags, skip link, `overscroll-behavior: contain`, `touch-action: manipulation`, `text-wrap: balance`, `aria-activedescendant`, `scrollIntoView`, typographic `…`, staggered KPI reveal, SVG chart hover emphasis).
- Fresh v2.1.0 screenshots: `docs/screenshots/ems-dashboard.png`, `docs/screenshots/ems-inspector.png`, and `docs/screenshots/ems-northwind.png`.

### Changed
- Upgraded to **SAP CAP v10** (`@sap/cds@^10.2.3`, `@sap/cds-dk@^10.2.2`), **Express 5** (`^5.3.0`), **`@cap-js/sqlite` v3** (`^3.1.3`), **`@eslint/js` v10** (`^10.0.1`), and GitHub Actions `v7` (fixing CAP v10 `after('CREATE')` `{ affected }` response handling).
- Regenerated `EMS/docs/EmployeeService.openapi3.json` and updated `README.md`.

## [2.0.0] - 2027-01-02

### Added
- `EMS`: Organization hierarchy (`Employees.manager` self-association, `directReports`), pure helper `EMS/srv/lib/org.js` (cycle detection + depth-first `buildOrgTree`), `orgChart()` OData V4 function, cycle blocking (`400`/`409`), and automatic direct-report reassignment on `terminate`.
- `EMS`: Optimistic concurrency via `@odata.etag` on `modifiedAt` for `Departments`, `Employees`, and `LeaveRequests` (`428 Precondition Required` / `412 Precondition Failed`), wired with `If-Match` headers across dashboard mutations and integration tests.
- `EMS`: Draft-enabled `PerformanceReviews` entity (`@odata.draft.enabled`, `Draft → Submitted → Completed`, `submit`/`complete` bound actions with `@Core.OperationAvailable`, `ReviewCompleted` post-commit domain event, `AuditLogs` entries, and Fiori annotations).
- `EMS`: Bulk CSV import (`EMS/srv/lib/csv-import.js`, `importEmployeesCsv` `HRAdmin` action) with RFC 4180 parsing, 200-row cap, header/field/department/duplicate validation, partial success report, and `BULK_IMPORTED` audit entry.
- `EMS`: Multi-entity Fiori Elements V4 routing (`Employees`, `Departments`, `LeaveRequests`, `PerformanceReviews`) in `manifest.json` and SAP Horizon-style tile hub at `EMS/app/launchpad.html`.
- `EMS`: Upgraded portal dashboard (`EMS/app/index.html`) with server-side OData V4 pagination (`$top`, `$skip`, `$count=true`, debounced `$filter`), **Bulk Import CSV** modal (template download + file upload), **Org Chart** tab, **Performance Reviews (Draft)** tab, **Analytics & Conflicts** tab with pure inline SVG charts (payroll vs. budget bars + status donut), `Home`/`End` keyboard tab nav, and `min="0.01"` on `import-salary`.
- `docs/interview-guide.md` mapping every implemented pattern, trade-off, and BTP upgrade path directly to interview Q&A.

### Changed
- `EMS`: bumped `EMS/package.json`, `EMS/mta.yaml`, and `manifest.json` to `2.0.0`, regenerated `EMS/docs/EmployeeService.openapi3.json`, and updated `README.md`, `EMS/README.md`, and `docs/architecture.md`.

## [1.7.0] - 2027-01-02

### Added
- `EMS`: zero-dependency Northwind OData V4 client (`EMS/srv/lib/northwind.js`) using native `fetch` with `AbortController` timeout, `NORTHWIND_MOCK=true` offline test fixture mode, explicit `502` upstream errors (no silent fake fallback), and `EMS/test/northwind.test.js`.
- `EMS`: `externalEmployees()` (`Manager`/`HRAdmin`, read-only with `alreadyImported` status) and `importNorthwindEmployee(northwindId, department_ID, salary, email)` (`HRAdmin` only, duplicate/validation guards, synthetic `@example.com` email fallback, `EMPLOYEE_IMPORTED` audit entry) in `EmployeeService`.
- `EMS`: **External Directory (Northwind OData V4)** tab (lazy-loaded) and prefilled `HRAdmin` **Import to EMS** dialog in `EMS/app/index.html`.
- `EMS`: `cds.requires.Northwind` config in `EMS/package.json` and commented optional `destination` resource template in `EMS/mta.yaml`.

### Changed
- `EMS`: bumped `EMS/package.json`, `EMS/mta.yaml`, and `manifest.json` to `1.7.0`, regenerated `EMS/docs/EmployeeService.openapi3.json`, and updated `README.md`, `EMS/README.md`, and `docs/architecture.md`.

## [1.6.0] - 2027-01-02

### Added
- `EMS`: runnable SAP Fiori Elements V4 app (`EMS/app/employees/webapp/index.html`, SAPUI5 `1.120.21` / `sap_horizon` theme), linked from `EMS/app/index.html`.
- `EMS`: dynamic action enablement via native CDS `case` boolean columns `isActiveForAction` (`Employees`) and `isPendingAction` (`LeaveRequests`), bound to `@Core.OperationAvailable` on `promote`, `transfer`, `terminate`, `approve`, `decline`, and `cancel`.
- `EMS`: `@Measures.ISOCurrency: currency_code` on `Employees.salary` and `Departments.budget`, `@UI.Hidden` on technical helper columns, `@UI.LineItem #EmployeeLeaves` (without redundant `Employee` column on the Employee Object Page), `Departments` and `LeaveRequests` Object Page `Facets`/`FieldGroup`/`HeaderFacets`, and full `{i18n>...}` label coverage in `EMS/_i18n/i18n.properties`.
- `EMS`: expanded `EMS/test/fiori-app.test.js` to verify `index.html`, `manifest.json`, every `{{...}}` and `{i18n>...}` key, and compiled EDMX V4 output (`Core.OperationAvailable`, `Measures.ISOCurrency`, `UI.Hidden`).

### Changed
- `EMS`: restored `flexEnabled: true` (matching `variantManagement: "Page"`) with `LocalStorageConnector` in `index.html`, converted `fullName` to a native CDS expression (`$filter`/`$orderby`-ready), and added element-level `@title` labels.
- `EMS`: removed redundant `entitySet` properties in `manifest.json`, bumped `EMS/package.json`, `EMS/mta.yaml`, and `manifest.json` to `1.6.0`, regenerated `EMS/docs/EmployeeService.openapi3.json`, and updated `README.md` and `EMS/README.md`.

## [1.5.0] - 2026-12-31

### Added
- `EMS`: typed CAP domain events `EmployeePromoted` and `LeaveStatusChanged` emitted after successful conditional DB updates (ready for SAP Event Mesh binding).
- `EMS`: custom server bootstrap `EMS/srv/server.js` registering `/health/ready` DB readiness probe (`SELECT 1`) and safe `X-Correlation-ID` tracing header, wired into `EMS/mta.yaml` HTTP health check.
- `EMS`: virtual `statusCriticality` elements on `Employees` and `LeaveRequests`, enriched Fiori Elements V4 annotations (`Common.Text`, `Common.ValueList`, `UI.Criticality`, `UI.HeaderFacets`/`DataPoint`, `UI.DataFieldForAction`, nested `leaveRequests` Object Page facet), and `EMS/_i18n/i18n.properties`.
- `EMS`: Fiori Elements V4 app descriptor (`EMS/app/employees/webapp/manifest.json`, `Component.js`, `i18n/i18n.properties`) with automated structure tests (`EMS/test/fiori-app.test.js`).
- `docs/architecture.md` with BTP reference architecture Mermaid diagram, design rationale, and verification strategy.
- Expanded `conflicts.test.js`, dynamic CDS role/scope parity checks in `btp-config.test.js`, `EPIPE` guard in `EMS/mcp/server.js`, defensive sort guard in `conflicts.js`, and embedded dashboard screenshot in `EMS/README.md`.
- Bumped `EMS/package.json` and `EMS/mta.yaml` to `1.5.0`, regenerated `EMS/docs/EmployeeService.openapi3.json`, and updated `README.md` and `EMS/README.md`.

## [1.4.0] - 2026-12-31

### Added
- `EMS`: `leaveConflictsSummary(daysAhead)` OData V4 function (`Manager`/`HRAdmin`) and pure sweep-line helper `EMS/srv/lib/conflicts.js` detecting overlapping `Pending`/`Approved` department absences (`High`/`Medium` severity) with unit and integration tests.
- `EMS`: zero-dependency stdio MCP server (`EMS/mcp/server.js`, `npm run mcp`, `EMS/mcp/README.md`) exposing `get_leave_conflicts`, `get_department_summary`, and `get_leave_balance` for Claude Desktop / Claude Code, plus end-to-end stdio tests (`EMS/test/mcp.test.js`).
- `EMS`: SAP BTP Cloud Foundry deployment templates (`EMS/xs-security.json` and `EMS/mta.yaml`) aligned with `Employee`, `Manager`, and `HRAdmin` roles, with automated structure/parity checks (`EMS/test/btp-config.test.js`). *(Template only—untested on a live BTP subaccount.)*
- Real EMS dashboard screenshot embedded in root `README.md` (`docs/screenshots/ems-dashboard.png`).
- Bumped `EMS/package.json` version to `1.4.0`, regenerated `EMS/docs/EmployeeService.openapi3.json`, and updated `EMS/requests.http`, `README.md`, and `EMS/README.md`.

## [1.3.0] - 2026-12-29

### Added
- `EMS`: `LeaveRequests.cancel(reason)` action and `Cancelled` leave status (frees dates and annual leave balance, audited as `LEAVE_CANCELLED`).
- `EMS`: annual leave allowance enforcement (`20` days/year) on `CREATE` and `UPDATE` of `Annual` leave requests (excluding self on update and checking reassigned target employees).
- `EMS`: read-only `SalaryHistory` entity (`HRAdmin` only) recording structured role/salary transitions and rounded `changePct` from `promote` actions, with Fiori annotations.
- `EMS`: `exportEmployeesCsv()` function (`Manager` / `HRAdmin`) with RFC 4180 quoting and spreadsheet formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`).
- `EMS`: extracted pure helper modules `EMS/srv/lib/utils.js` and `EMS/srv/lib/csv.js` with dedicated unit tests in `EMS/test/lib.test.js`.
- `EMS`: dashboard `<search>` employee filter bar, **Export CSV** button, **Leave Balance** lookup, **Cancel** button on pending leaves, `Cancelled` badge styling, and **Salary History** tab.
- `EMS`: bumped `EMS/package.json` version to `1.3.0`, updated `npm test` to run `test/*.test.js`, regenerated `EMS/docs/EmployeeService.openapi3.json`, and updated `EMS/requests.http`, `README.md`, and `EMS/README.md`.

## [1.2.0] - 2026-12-21

### Added
- `EMS`: employee lifecycle actions `transfer(newDepartment, reason)` and `terminate(reason)` (auto-declining open pending leave requests), both restricted to `HRAdmin` and audited.
- `EMS`: HR analytics functions `employeeLeaveBalance(employeeId, year)` and `upcomingLeaves(daysAhead)`, plus `averageSalary` and `budgetUtilizationPct` on `departmentSummary()`.
- `EMS`: zero-dependency interactive web dashboard at `EMS/app/index.html` with dev-user switching, KPI summary cards, responsive tables, light-dismiss modals, inline dialog validation errors, and light/dark mode support.
- `EMS`: generated OpenAPI 3.0.2 specification at `EMS/docs/EmployeeService.openapi3.json` with `npm run openapi` script and service metadata annotations.
- `my-bookshop`: unit test suite (`my-bookshop/test/service.test.js`) wired into `npm test` and GitHub Actions CI.

### Fixed
- `my-bookshop`: fixed falsy validation checks allowing `price: 0`, rounded 10% overstock discount to 2 decimals, guarded partial-select read fields, and removed unused `@sap/cds` import.
- `EMS`: hardened validation for department `code`/`name`/`budget`, deleting occupied departments, invalid `hireDate` values, and blocking direct `Terminated` status mutations outside the `terminate` action.
- `CI`: bumped workflow Node.js version to `24`, added `npm run openapi` verification in `ems`, and added `bookshop` unit test job.

## [1.1.0] - 2026-12-20

### Added
- Role-based access control (`@requires` / `@restrict`) for `HRAdmin`, `Manager`, and `Employee` roles in `EmployeeService`, with `[development]` mocked users in `EMS/package.json`.
- Read-only `AuditLogs` entity (`HRAdmin` only) automatically recording `EMPLOYEE_CREATED`, `EMPLOYEE_PROMOTED`, `LEAVE_APPROVED`, and `LEAVE_DECLINED` events.
- Ready-to-run HTTP request collection (`EMS/requests.http`) and `AuditLogs` Fiori annotations.
- Open-source community health files: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue/PR templates, and Dependabot configuration.

### Fixed
- Added `@eslint/js@^9` peer dependency and `@sap/cds-dk@^9` devDependency so `npm ci`, `npm test`, and `npm run build` pass cleanly in CI.

### Security
- Updated transitive dependencies via `npm audit fix`.

## [1.0.0] - 2026-12-20

### Added
- Initial `EMS` SAP CAP v9 project with `Departments`, `Employees`, and `LeaveRequests` schema, synthetic seed data, OData V4 service (`/api/ems`), `approve` / `decline` / `promote` actions, `departmentSummary()` function, Fiori annotations, integration tests, MIT `LICENSE`, and GitHub Actions CI.
