# EMS MCP Server (Claude & Joule Studio Integration)

Zero-dependency **Model Context Protocol (MCP)** stdio wrapper around the EMS SAP CAP OData V4 service. It calls live EMS endpoints using real RBAC credentials—no fake AI prose and no extra npm packages.

## Exposed Tools

| Tool | CAP Endpoint | Purpose |
| --- | --- | --- |
| `get_leave_conflicts` | `GET /leaveConflictsSummary(daysAhead=...)` | Find overlapping `Pending`/`Approved` absences across 2+ non-terminated employees in the same department, ranked `High` / `Medium`. |
| `get_department_summary` | `GET /departmentSummary()` | Return headcount, active count, payroll, average salary, budget, and utilization %. |
| `get_leave_balance` | `GET /employeeLeaveBalance(employeeId='...',year=...)` | Check annual allowance, approved used days, pending days, and remaining days. |

## Local Usage

1. Start the EMS CAP server in one terminal:
   ```bash
   cd EMS
   npm start
   ```
2. Point Claude Desktop / Claude Code at `EMS/mcp/server.js`:
   ```json
   {
     "mcpServers": {
       "ems-cap": {
         "command": "node",
         "args": ["/absolute/path/to/sap_capproject/EMS/mcp/server.js"],
         "env": {
           "EMS_BASE_URL": "http://localhost:4004/api/ems",
           "EMS_USERNAME": "manager",
           "EMS_PASSWORD": "manager"
         }
       }
     }
   }
   ```

> **Note:** Default credentials (`manager`/`manager`) are for the `[development]` mocked-auth profile only. Replace with a scoped technical user / OAuth flow when targeting a deployed SAP BTP service.

## SAP Joule Studio

To wire the same analytics into **SAP Joule Studio Actions**, import [`../docs/EmployeeService.openapi3.json`](../docs/EmployeeService.openapi3.json) directly—it already documents `leaveConflictsSummary`, `departmentSummary`, and `employeeLeaveBalance`.
