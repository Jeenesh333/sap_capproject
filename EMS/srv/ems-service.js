const cds = require('@sap/cds');
const {
  DAY_MS,
  ANNUAL_LEAVE_ALLOWANCE,
  extractId,
  parseIsoDate,
  formatUtcDate,
  round2,
  fullNameOf,
  isValidEmail,
} = require('./lib/utils');
const { toCsv } = require('./lib/csv');
const { findLeaveConflicts } = require('./lib/conflicts');
const { wouldCreateCycle, buildOrgTree } = require('./lib/org');
const { REQUIRED_HEADERS, parseCsv } = require('./lib/csv-import');
const {
  NorthwindError,
  isMockMode,
  buildSyntheticEmail,
  fetchNorthwindEmployees,
  fetchNorthwindEmployee,
  fetchNorthwindCustomers,
} = require('./lib/northwind');

module.exports = class EmployeeService extends cds.ApplicationService {
  async init() {
    const { Departments, Employees, LeaveRequests, PerformanceReviews } = this.entities;
    const {
      Departments: DbDepartments,
      Employees: DbEmployees,
      LeaveRequests: DbLeaveRequests,
      AuditLogs: DbAuditLogs,
      SalaryHistory: DbSalaryHistory,
      PerformanceReviews: DbPerformanceReviews,
    } = cds.entities('ems');

    const recordAudit = (req, action, entityName, entityId, details) =>
      INSERT.into(DbAuditLogs).entries({
        actor: req.user?.id || 'anonymous',
        action,
        entityName,
        entityId: String(entityId),
        details,
      });

    // Departments validation & referential integrity
    this.before(['CREATE', 'UPDATE'], Departments, (req) => {
      const { code, name, budget } = req.data;
      if (code !== undefined && !String(code).trim()) {
        return req.error(400, 'Department code cannot be empty.');
      }
      if (name !== undefined && !String(name).trim()) {
        return req.error(400, 'Department name cannot be empty.');
      }
      if (budget !== undefined) {
        const value = Number(budget);
        if (!Number.isFinite(value) || value < 0) {
          return req.error(400, 'Department budget cannot be negative.');
        }
      }
    });

    this.before('DELETE', Departments, async (req) => {
      const id = extractId(req.params[0]) || req.data.ID;
      const assigned = await SELECT.one
        .from(DbEmployees)
        .columns('ID')
        .where({ department_ID: id, status: { '!=': 'Terminated' } });
      if (assigned) {
        return req.error(409, 'Cannot delete a department that still has active or on-leave employees.');
      }
    });

    // Employees validation & lifecycle handlers
    this.before('CREATE', Employees, (req) => {
      if (req.data.status === 'Terminated') {
        return req.error(400, 'Cannot create an employee with status Terminated.');
      }
    });

    this.before('UPDATE', Employees, async (req) => {
      const id = extractId(req.params[0]) || req.data.ID;
      const existing = await SELECT.one.from(DbEmployees).columns('ID', 'status').where({ ID: id });
      if (!existing) return req.error(404, 'Employee not found.');
      if (existing.status === 'Terminated') {
        return req.error(409, 'Cannot modify a terminated employee.');
      }
      if (req.data.status === 'Terminated') {
        return req.error(400, 'Use the terminate action to offboard an employee.');
      }
    });

    this.before(['CREATE', 'UPDATE'], Employees, async (req) => {
      const data = req.data;

      if (data.email !== undefined && !isValidEmail(data.email)) {
        return req.error(400, 'Please provide a valid email address.');
      }

      if (data.hireDate !== undefined && !parseIsoDate(data.hireDate)) {
        return req.error(400, 'Hire date must use YYYY-MM-DD format.');
      }

      if (data.salary !== undefined) {
        const salary = Number(data.salary);
        if (!Number.isFinite(salary) || salary <= 0) {
          return req.error(400, 'Salary must be greater than zero.');
        }
      }

      if (data.department_ID) {
        const dept = await SELECT.one.from(DbDepartments).columns('ID').where({ ID: data.department_ID });
        if (!dept) {
          return req.error(400, `Department ${data.department_ID} does not exist.`);
        }
      }

      if (data.manager_ID) {
        const empId = extractId(req.params[0]) || data.ID;
        if (empId && data.manager_ID === empId) {
          return req.error(400, 'An employee cannot manage themselves.');
        }
        const mgr = await SELECT.one.from(DbEmployees).columns('ID', 'status').where({ ID: data.manager_ID });
        if (!mgr) {
          return req.error(400, `Manager ${data.manager_ID} does not exist.`);
        }
        if (mgr.status === 'Terminated') {
          return req.error(409, 'Cannot assign a terminated employee as manager.');
        }
        if (empId) {
          const allEmps = await SELECT.from(DbEmployees).columns('ID', 'manager_ID');
          if (wouldCreateCycle(allEmps, empId, data.manager_ID)) {
            return req.error(409, 'Assigning this manager would create a reporting cycle.');
          }
        }
      }
    });

    this.after('CREATE', Employees, async (result, req) => {
      // CAP v10 returns { affected } from CREATE; read created fields from req.data (keeping v9 fallback)
      const entity = result?.ID ? result : req.data;
      if (!entity?.ID) return;
      await recordAudit(
        req,
        'EMPLOYEE_CREATED',
        'Employees',
        entity.ID,
        `Created ${entity.employeeId || entity.ID} (${entity.role})`
      );
    });

    // LeaveRequests validation & workflow
    this.before('CREATE', LeaveRequests, async (req) => {
      if (req.data.status && req.data.status !== 'Pending') {
        return req.error(400, 'New leave requests must start with status Pending.');
      }
      req.data.status = 'Pending';
      await validateLeaveRequest(req, null);
    });

    this.before('UPDATE', LeaveRequests, async (req) => {
      const id = extractId(req.params[0]) || req.data.ID;
      const existing = await SELECT.one.from(DbLeaveRequests).where({ ID: id });
      if (!existing) return req.error(404, 'Leave request not found.');

      if (req.data.status !== undefined && req.data.status !== existing.status) {
        return req.error(400, 'Use the approve, decline, or cancel action to change leave status.');
      }
      if (existing.status !== 'Pending') {
        return req.error(409, `Cannot modify a ${existing.status.toLowerCase()} leave request.`);
      }
      await validateLeaveRequest(req, existing);
    });

    const validateLeaveRequest = async (req, existing) => {
      const has = (key) => Object.prototype.hasOwnProperty.call(req.data, key);
      const employeeId = has('employee_ID') ? req.data.employee_ID : existing?.employee_ID;
      const leaveType = has('type') ? req.data.type : (existing?.type ?? 'Annual');
      const startStr = has('startDate') ? req.data.startDate : existing?.startDate;
      const endStr = has('endDate') ? req.data.endDate : existing?.endDate;

      if (!employeeId) return req.error(400, 'Employee is required.');
      if (!leaveType) return req.error(400, 'Leave type is required.');
      const employee = await SELECT.one.from(DbEmployees).columns('ID', 'status').where({ ID: employeeId });
      if (!employee) return req.error(400, `Employee ${employeeId} does not exist.`);
      if (employee.status === 'Terminated') {
        return req.error(409, 'Terminated employees cannot submit leave requests.');
      }

      const start = parseIsoDate(startStr);
      const end = parseIsoDate(endStr);
      if (!start || !end) {
        return req.error(400, 'Dates must use YYYY-MM-DD format.');
      }
      if (end < start) {
        return req.error(400, 'End date cannot be earlier than start date.');
      }

      const overlapQuery = SELECT.one
        .from(DbLeaveRequests)
        .columns('ID', 'startDate', 'endDate')
        .where({
          employee_ID: employeeId,
          status: { in: ['Pending', 'Approved'] },
          startDate: { '<=': endStr },
          endDate: { '>=': startStr },
        });
      if (existing?.ID) overlapQuery.and({ ID: { '!=': existing.ID } });

      const overlap = await overlapQuery;
      if (overlap) {
        return req.error(
          409,
          `Leave overlaps an existing request (${overlap.startDate} to ${overlap.endDate}).`
        );
      }

      const days = Math.floor((end - start) / DAY_MS) + 1;

      if (leaveType === 'Annual') {
        // shortcut: attributes leave days to startDate's year; split across years if policy requires exact proration
        const yearPrefix = startStr.slice(0, 4) + '-';
        const existingAnnualQuery = SELECT.from(DbLeaveRequests)
          .columns('ID', 'startDate', 'days')
          .where({
            employee_ID: employeeId,
            type: 'Annual',
            status: { in: ['Pending', 'Approved'] },
          });
        if (existing?.ID) existingAnnualQuery.and({ ID: { '!=': existing.ID } });

        const existingAnnual = await existingAnnualQuery;
        const alreadyBooked = existingAnnual
          .filter((l) => String(l.startDate).startsWith(yearPrefix))
          .reduce((sum, l) => sum + Number(l.days || 0), 0);

        if (alreadyBooked + days > ANNUAL_LEAVE_ALLOWANCE) {
          const remaining = Math.max(0, ANNUAL_LEAVE_ALLOWANCE - alreadyBooked);
          return req.error(
            409,
            `Annual leave exceeds ${ANNUAL_LEAVE_ALLOWANCE}-day allowance for ${startStr.slice(0, 4)} (${remaining} day(s) remaining).`
          );
        }
      }

      req.data.days = days;
    };

    const transitionLeave = async (req, nextStatus, auditAction, noteText) => {
      const id = extractId(req.params[0]);
      const current = await SELECT.one.from(DbLeaveRequests).where({ ID: id });
      if (!current) return req.error(404, 'Leave request not found.');
      if (current.status !== 'Pending') {
        return req.error(409, `Leave request is already ${current.status}.`);
      }

      const note = noteText?.trim() || null;
      const affected = await UPDATE(DbLeaveRequests)
        .set({ status: nextStatus, reviewerNote: note })
        .where({ ID: id, status: 'Pending' });
      if (!affected) {
        return req.error(409, 'Leave request status changed concurrently; please retry.');
      }
      await recordAudit(
        req,
        auditAction,
        'LeaveRequests',
        id,
        `Status set to ${nextStatus}${note ? `: ${note}` : ''}`
      );
      const emp = await SELECT.one.from(DbEmployees).columns('employeeId').where({ ID: current.employee_ID });
      const eventPayload = {
        leaveId: id,
        employeeId: emp?.employeeId || null,
        previousStatus: current.status,
        newStatus: nextStatus,
        actor: req.user?.id || 'anonymous',
        note,
      };
      req.on('succeeded', () => this.emit('LeaveStatusChanged', eventPayload));
      return SELECT.one.from(LeaveRequests).where({ ID: id });
    };

    this.on('approve', LeaveRequests, (req) => transitionLeave(req, 'Approved', 'LEAVE_APPROVED', req.data.note));
    this.on('decline', LeaveRequests, (req) => transitionLeave(req, 'Rejected', 'LEAVE_DECLINED', req.data.note));
    this.on('cancel', LeaveRequests, (req) => transitionLeave(req, 'Cancelled', 'LEAVE_CANCELLED', req.data.reason));

    // Employee actions
    this.on('promote', Employees, async (req) => {
      const id = extractId(req.params[0]);
      const current = await SELECT.one.from(DbEmployees).where({ ID: id });
      if (!current) return req.error(404, 'Employee not found.');
      if (current.status === 'Terminated') {
        return req.error(409, 'Cannot promote a terminated employee.');
      }

      const newRole = req.data.newRole?.trim();
      const newSalary = Number(req.data.newSalary);
      const oldSalary = Number(current.salary);
      if (!newRole) return req.error(400, 'New role is required.');
      if (!Number.isFinite(newSalary) || newSalary <= 0) {
        return req.error(400, 'New salary must be greater than zero.');
      }
      if (newSalary < oldSalary) {
        return req.error(400, 'New salary cannot be lower than current salary.');
      }

      const roundedSalary = round2(newSalary);
      const changePct = oldSalary > 0 ? round2(((roundedSalary - oldSalary) / oldSalary) * 100) : 0;

      const affected = await UPDATE(DbEmployees)
        .set({ role: newRole, salary: roundedSalary })
        .where({ ID: id, status: { '!=': 'Terminated' }, salary: oldSalary, role: current.role });
      if (!affected) {
        return req.error(409, 'Employee state changed concurrently; please retry.');
      }
      await INSERT.into(DbSalaryHistory).entries({
        employee_ID: id,
        previousRole: current.role,
        newRole,
        previousSalary: oldSalary,
        newSalary: roundedSalary,
        changePct,
        changedBy: req.user?.id || 'anonymous',
      });
      await recordAudit(
        req,
        'EMPLOYEE_PROMOTED',
        'Employees',
        id,
        `${current.role} (${oldSalary}) -> ${newRole} (${roundedSalary})`
      );
      const promotedPayload = {
        employeeId: current.employeeId,
        previousRole: current.role,
        newRole,
        previousSalary: oldSalary,
        newSalary: roundedSalary,
        changePct,
        changedBy: req.user?.id || 'anonymous',
      };
      req.on('succeeded', () => this.emit('EmployeePromoted', promotedPayload));
      return SELECT.one.from(Employees).where({ ID: id });
    });

    this.on('transfer', Employees, async (req) => {
      const id = extractId(req.params[0]);
      const current = await SELECT.one.from(DbEmployees).where({ ID: id });
      if (!current) return req.error(404, 'Employee not found.');
      if (current.status === 'Terminated') {
        return req.error(409, 'Cannot transfer a terminated employee.');
      }

      const newDepartmentId = req.data.newDepartment;
      if (!newDepartmentId) return req.error(400, 'Target department is required.');
      if (newDepartmentId === current.department_ID) {
        return req.error(409, 'Employee is already in the target department.');
      }

      const [oldDept, newDept] = await Promise.all([
        current.department_ID
          ? SELECT.one.from(DbDepartments).columns('code').where({ ID: current.department_ID })
          : null,
        SELECT.one.from(DbDepartments).columns('ID', 'code').where({ ID: newDepartmentId }),
      ]);
      if (!newDept) return req.error(400, `Department ${newDepartmentId} does not exist.`);

      const reason = req.data.reason?.trim() || null;
      const affected = await UPDATE(DbEmployees)
        .set({ department_ID: newDept.ID })
        .where({ ID: id, status: { '!=': 'Terminated' }, department_ID: current.department_ID });
      if (!affected) {
        return req.error(409, 'Employee state changed concurrently; please retry.');
      }
      await recordAudit(
        req,
        'EMPLOYEE_TRANSFERRED',
        'Employees',
        id,
        `${oldDept?.code || 'NONE'} -> ${newDept.code}${reason ? `: ${reason}` : ''}`
      );
      return SELECT.one.from(Employees).where({ ID: id });
    });

    this.on('terminate', Employees, async (req) => {
      const id = extractId(req.params[0]);
      const current = await SELECT.one.from(DbEmployees).where({ ID: id });
      if (!current) return req.error(404, 'Employee not found.');
      if (current.status === 'Terminated') {
        return req.error(409, 'Employee is already terminated.');
      }

      const reason = req.data.reason?.trim() || null;
      const pendingLeaves = await SELECT.from(DbLeaveRequests)
        .columns('ID')
        .where({ employee_ID: id, status: 'Pending' });

      const affected = await UPDATE(DbEmployees)
        .set({ status: 'Terminated' })
        .where({ ID: id, status: { '!=': 'Terminated' } });
      if (!affected) {
        return req.error(409, 'Employee is already terminated.');
      }
      if (pendingLeaves.length > 0) {
        await UPDATE(DbLeaveRequests)
          .set({ status: 'Rejected', reviewerNote: 'Auto-declined due to employee termination' })
          .where({ employee_ID: id, status: 'Pending' });
        const actor = req.user?.id || 'anonymous';
        const autoEvents = pendingLeaves.map((leave) => ({
          leaveId: leave.ID,
          employeeId: current.employeeId,
          previousStatus: 'Pending',
          newStatus: 'Rejected',
          actor,
          note: 'Auto-declined due to employee termination',
        }));
        req.on('succeeded', async () => {
          for (const payload of autoEvents) {
            await this.emit('LeaveStatusChanged', payload);
          }
        });
      }

      const directReports = await SELECT.from(DbEmployees)
        .columns('ID')
        .where({ manager_ID: id, status: { '!=': 'Terminated' } });
      if (directReports.length > 0) {
        await UPDATE(DbEmployees)
          .set({ manager_ID: current.manager_ID || null })
          .where({ manager_ID: id, status: { '!=': 'Terminated' } });
      }

      await recordAudit(
        req,
        'EMPLOYEE_TERMINATED',
        'Employees',
        id,
        `Terminated ${current.employeeId} (auto-declined ${pendingLeaves.length} pending leave(s), reassigned ${directReports.length} report(s))${reason ? `: ${reason}` : ''}`
      );
      return SELECT.one.from(Employees).where({ ID: id });
    });

    // Analytics & Reporting functions
    this.on('departmentSummary', async () => {
      const [departments, employees] = await Promise.all([
        SELECT.from(Departments).orderBy('code'),
        SELECT.from(Employees).columns('department_ID', 'status', 'salary'),
      ]);

      return departments.map((dept) => {
        const members = employees.filter((e) => e.department_ID === dept.ID && e.status !== 'Terminated');
        const activeCount = members.filter((e) => e.status === 'Active').length;
        const totalSalary = round2(members.reduce((sum, e) => sum + Number(e.salary || 0), 0));
        const averageSalary = members.length ? round2(totalSalary / members.length) : 0;
        const budget = round2(dept.budget || 0);
        const budgetUtilizationPct = budget > 0 ? round2((totalSalary / budget) * 100) : 0;

        return {
          departmentCode: dept.code,
          departmentName: dept.name,
          headcount: members.length,
          activeCount,
          totalSalary,
          averageSalary,
          budget,
          remainingBudget: round2(budget - totalSalary),
          budgetUtilizationPct,
        };
      });
    });

    this.on('employeeLeaveBalance', async (req) => {
      const employeeId = req.data.employeeId?.trim();
      if (!employeeId) return req.error(400, 'employeeId is required.');

      const year = req.data.year ?? new Date().getUTCFullYear();
      if (!Number.isInteger(year) || year < 2000 || year > 2100) {
        return req.error(400, 'year must be an integer between 2000 and 2100.');
      }

      const employee = await SELECT.one
        .from(DbEmployees)
        .columns('ID', 'employeeId', 'firstName', 'lastName')
        .where({ employeeId });
      if (!employee) return req.error(404, `Employee ${employeeId} not found.`);

      const yearPrefix = `${year}-`;
      const leaves = await SELECT.from(DbLeaveRequests)
        .columns('type', 'startDate', 'days', 'status')
        .where({ employee_ID: employee.ID, type: 'Annual' });

      let usedApprovedDays = 0;
      let pendingDays = 0;
      for (const leave of leaves) {
        if (!String(leave.startDate).startsWith(yearPrefix)) continue;
        if (leave.status === 'Approved') usedApprovedDays += Number(leave.days || 0);
        else if (leave.status === 'Pending') pendingDays += Number(leave.days || 0);
      }

      return {
        employeeId: employee.employeeId,
        fullName: fullNameOf(employee),
        year,
        annualAllowance: ANNUAL_LEAVE_ALLOWANCE,
        usedApprovedDays,
        pendingDays,
        remainingDays: Math.max(0, ANNUAL_LEAVE_ALLOWANCE - usedApprovedDays - pendingDays),
      };
    });

    this.on('upcomingLeaves', async (req) => {
      const daysAhead = req.data.daysAhead ?? 30;
      if (!Number.isInteger(daysAhead) || daysAhead < 1 || daysAhead > 365) {
        return req.error(400, 'daysAhead must be an integer between 1 and 365.');
      }

      const now = new Date();
      const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const cutoffUtc = new Date(todayUtc.getTime() + daysAhead * DAY_MS);
      const todayStr = formatUtcDate(todayUtc);
      const cutoffStr = formatUtcDate(cutoffUtc);

      const [leaves, employees, departments] = await Promise.all([
        SELECT.from(DbLeaveRequests)
          .where({
            status: 'Approved',
            endDate: { '>=': todayStr },
            startDate: { '<=': cutoffStr },
          })
          .orderBy('startDate'),
        SELECT.from(DbEmployees).columns('ID', 'employeeId', 'firstName', 'lastName', 'department_ID'),
        SELECT.from(DbDepartments).columns('ID', 'code'),
      ]);

      const empById = new Map(employees.map((e) => [e.ID, e]));
      const deptCodeById = new Map(departments.map((d) => [d.ID, d.code]));

      return leaves.map((leave) => {
        const emp = empById.get(leave.employee_ID);
        return {
          leaveId: leave.ID,
          employeeId: emp?.employeeId || null,
          fullName: emp ? fullNameOf(emp) : null,
          departmentCode: emp?.department_ID ? deptCodeById.get(emp.department_ID) || null : null,
          type: leave.type,
          startDate: leave.startDate,
          endDate: leave.endDate,
          days: leave.days,
        };
      });
    });

    this.on('leaveConflictsSummary', async (req) => {
      const daysAhead = req.data.daysAhead ?? 30;
      if (!Number.isInteger(daysAhead) || daysAhead < 1 || daysAhead > 365) {
        return req.error(400, 'daysAhead must be an integer between 1 and 365.');
      }

      const now = new Date();
      const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const cutoffUtc = new Date(todayUtc.getTime() + daysAhead * DAY_MS);
      const todayStr = formatUtcDate(todayUtc);
      const cutoffStr = formatUtcDate(cutoffUtc);

      const [leaves, employees, departments] = await Promise.all([
        SELECT.from(DbLeaveRequests).where({
          status: { in: ['Pending', 'Approved'] },
          endDate: { '>=': todayStr },
          startDate: { '<=': cutoffStr },
        }),
        SELECT.from(DbEmployees).columns('ID', 'employeeId', 'firstName', 'lastName', 'status', 'department_ID'),
        SELECT.from(DbDepartments).columns('ID', 'code', 'name'),
      ]);

      return findLeaveConflicts(leaves, employees, departments, todayStr, cutoffStr);
    });

    this.on('exportEmployeesCsv', async () => {
      const [employees, departments] = await Promise.all([
        SELECT.from(DbEmployees).orderBy('employeeId'),
        SELECT.from(DbDepartments).columns('ID', 'code'),
      ]);
      const deptCodeById = new Map(departments.map((d) => [d.ID, d.code]));

      const headers = [
        'employeeId',
        'fullName',
        'email',
        'role',
        'departmentCode',
        'status',
        'hireDate',
        'salary',
        'currency',
      ];
      const rows = employees.map((emp) => [
        emp.employeeId,
        fullNameOf(emp),
        emp.email,
        emp.role,
        emp.department_ID ? deptCodeById.get(emp.department_ID) || '' : '',
        emp.status,
        emp.hireDate,
        emp.salary,
        emp.currency_code || 'USD',
      ]);

      return toCsv(headers, rows);
    });

    // External Northwind OData V4 directory mashup (read-only + HRAdmin import)
    const northwindOpts = () => {
      const cfg = cds.env.requires?.Northwind || {};
      return { baseUrl: cfg.url, timeoutMs: cfg.timeoutMs };
    };

    this.on('externalEmployees', async (req) => {
      let remoteRows;
      try {
        remoteRows = await fetchNorthwindEmployees(northwindOpts());
      } catch (err) {
        if (err instanceof NorthwindError) return req.error(err.status, err.message);
        throw err;
      }

      const existing = await SELECT.from(DbEmployees)
        .columns('employeeId')
        .where({ employeeId: { like: 'NW-%' } });
      const importedIds = new Set(existing.map((e) => e.employeeId));

      return remoteRows.map((row) => ({
        ...row,
        alreadyImported: importedIds.has(`NW-${row.northwindId}`),
      }));
    });

    this.on('importNorthwindEmployee', async (req) => {
      let remoteEmp;
      try {
        remoteEmp = await fetchNorthwindEmployee(req.data.northwindId, northwindOpts());
      } catch (err) {
        if (err instanceof NorthwindError) return req.error(err.status, err.message);
        throw err;
      }

      const salary = Number(req.data.salary);
      const roundedSalary = Number.isFinite(salary) ? round2(salary) : NaN;
      if (!Number.isFinite(roundedSalary) || roundedSalary <= 0) {
        return req.error(400, 'Salary must be greater than zero.');
      }
      if (roundedSalary > 99999999.99) {
        return req.error(400, 'Salary cannot exceed 99999999.99.');
      }

      const rawEmail = req.data.email !== undefined && req.data.email !== null ? String(req.data.email).trim() : '';
      if (rawEmail.length > 120) {
        return req.error(400, 'Email must be 120 characters or fewer.');
      }
      const email = rawEmail ? rawEmail.toLowerCase() : buildSyntheticEmail(remoteEmp);
      if (!isValidEmail(email)) {
        return req.error(400, 'Please provide a valid email address.');
      }

      const departmentId = req.data.department_ID || null;
      if (departmentId) {
        const dept = await SELECT.one.from(DbDepartments).columns('ID').where({ ID: departmentId });
        if (!dept) {
          return req.error(400, `Department ${departmentId} does not exist.`);
        }
      }

      const employeeId = `NW-${remoteEmp.northwindId}`;
      const existingById = await SELECT.one.from(DbEmployees).columns('ID').where({ employeeId });
      if (existingById) {
        return req.error(409, `Northwind employee ${employeeId} has already been imported.`);
      }
      const existingByEmail = await SELECT.one.from(DbEmployees).columns('ID').where`LOWER(email) = ${email}`;
      if (existingByEmail) {
        return req.error(409, `An employee with email ${email} already exists.`);
      }

      const newId = cds.utils.uuid();
      try {
        await INSERT.into(DbEmployees).entries({
          ID: newId,
          employeeId,
          firstName: remoteEmp.firstName,
          lastName: remoteEmp.lastName,
          email,
          role: remoteEmp.title,
          status: 'Active',
          hireDate: remoteEmp.hireDate,
          salary: roundedSalary,
          currency_code: 'USD',
          department_ID: departmentId,
        });
      } catch (err) {
        const code = String(err?.code || '');
        const msg = String(err?.message || '');
        if (code === 'SQLITE_CONSTRAINT_UNIQUE' || code === '23505' || code === '301' || /unique|duplicate/i.test(msg)) {
          return req.error(409, `Northwind employee ${employeeId} or email ${email} already exists.`);
        }
        throw err;
      }

      await recordAudit(
        req,
        'EMPLOYEE_IMPORTED',
        'Employees',
        newId,
        `Imported ${employeeId} (${remoteEmp.fullName}) from Northwind OData V4`
      );
      return SELECT.one.from(Employees).where({ ID: newId });
    });

    this.on('externalCustomers', async (req) => {
      try {
        return await fetchNorthwindCustomers({
          ...northwindOpts(),
          top: req.data.top,
          skip: req.data.skip,
          search: req.data.search,
        });
      } catch (err) {
        if (err instanceof NorthwindError) return req.error(err.status, err.message);
        throw err;
      }
    });

    this.on('syncNorthwindEmployees', async (req) => {
      const salary = Number(req.data.defaultSalary);
      const roundedSalary = Number.isFinite(salary) ? round2(salary) : NaN;
      if (!Number.isFinite(roundedSalary) || roundedSalary <= 0 || roundedSalary > 99999999.99) {
        return req.error(400, 'defaultSalary must be between 0.01 and 99999999.99.');
      }

      const deptId = req.data.defaultDepartment_ID || null;
      if (deptId) {
        const dept = await SELECT.one.from(DbDepartments).columns('ID').where({ ID: deptId });
        if (!dept) return req.error(400, `Department ${deptId} does not exist.`);
      }

      let remoteRows;
      try {
        remoteRows = await fetchNorthwindEmployees(northwindOpts());
      } catch (err) {
        if (err instanceof NorthwindError) return req.error(err.status, err.message);
        throw err;
      }

      const existing = await SELECT.from(DbEmployees).columns('employeeId', 'email');
      const seenIds = new Set(existing.map((e) => String(e.employeeId || '').toUpperCase()));
      const seenEmails = new Set(existing.map((e) => String(e.email || '').toLowerCase()));

      let importedCount = 0;
      let skippedCount = 0;
      for (const remoteEmp of remoteRows) {
        const employeeId = `NW-${remoteEmp.northwindId}`;
        const email = buildSyntheticEmail(remoteEmp);
        if (seenIds.has(employeeId.toUpperCase()) || seenEmails.has(email)) {
          skippedCount++;
          continue;
        }
        try {
          await INSERT.into(DbEmployees).entries({
            ID: cds.utils.uuid(),
            employeeId,
            firstName: remoteEmp.firstName,
            lastName: remoteEmp.lastName,
            email,
            role: remoteEmp.title,
            status: 'Active',
            hireDate: remoteEmp.hireDate,
            salary: roundedSalary,
            currency_code: 'USD',
            department_ID: deptId,
          });
          seenIds.add(employeeId.toUpperCase());
          seenEmails.add(email);
          importedCount++;
        } catch {
          skippedCount++;
        }
      }

      if (importedCount > 0) {
        await recordAudit(
          req,
          'NORTHWIND_BULK_SYNC',
          'Employees',
          'NORTHWIND',
          `Synced ${importedCount} of ${remoteRows.length} Northwind employees (${skippedCount} already present)`
        );
      }

      return {
        source: isMockMode(northwindOpts()) ? 'mock' : 'live',
        totalRemote: remoteRows.length,
        importedCount,
        skippedCount,
      };
    });

    // Organization chart (depth-first hierarchy view)
    this.on('orgChart', async () => {
      const [employees, departments] = await Promise.all([
        SELECT.from(DbEmployees).columns('ID', 'employeeId', 'firstName', 'lastName', 'role', 'status', 'department_ID', 'manager_ID'),
        SELECT.from(DbDepartments).columns('ID', 'code', 'name'),
      ]);
      return buildOrgTree(employees, departments);
    });

    // Bulk CSV import (partial success, HRAdmin only)
    this.on('importEmployeesCsv', async (req) => {
      let parsed;
      try {
        parsed = parseCsv(req.data.csv);
      } catch (err) {
        return req.error(400, err.message);
      }

      const missingHeaders = REQUIRED_HEADERS.filter((h) => !parsed.headers.includes(h));
      if (missingHeaders.length > 0) {
        return req.error(400, `Missing required CSV header(s): ${missingHeaders.join(', ')}`);
      }

      const [existingEmps, departments] = await Promise.all([
        SELECT.from(DbEmployees).columns('employeeId', 'email'),
        SELECT.from(DbDepartments).columns('ID', 'code'),
      ]);
      const seenIds = new Set(existingEmps.map((e) => String(e.employeeId || '').toUpperCase()));
      const seenEmails = new Set(existingEmps.map((e) => String(e.email || '').toLowerCase()));
      const deptByCode = new Map(departments.map((d) => [String(d.code || '').toUpperCase(), d.ID]));

      const errors = [];
      let importedCount = 0;

      for (const { rowNumber, columnCount, data } of parsed.rows) {
        const employeeId = data.employeeId || '';
        const firstName = data.firstName || '';
        const lastName = data.lastName || '';
        const email = (data.email || '').toLowerCase();
        const role = data.role || '';
        const hireDate = data.hireDate || '';
        const deptCode = (data.departmentCode || '').toUpperCase();
        const salaryNum = Number(data.salary);
        const roundedSalary = Number.isFinite(salaryNum) ? round2(salaryNum) : NaN;

        const fail = (message) => errors.push({ row: rowNumber, employeeId: employeeId.slice(0, 40), message: message.slice(0, 200) });

        if (columnCount !== parsed.headers.length) {
          fail(`Expected ${parsed.headers.length} columns but found ${columnCount}.`);
          continue;
        }

        if (!employeeId || employeeId.length > 16) { fail('employeeId is required (max 16 chars).'); continue; }
        if (!firstName || firstName.length > 60) { fail('firstName is required (max 60 chars).'); continue; }
        if (!lastName || lastName.length > 60) { fail('lastName is required (max 60 chars).'); continue; }
        if (!role || role.length > 80) { fail('role is required (max 80 chars).'); continue; }
        if (email.length > 120 || !isValidEmail(email)) { fail('Valid email (max 120 chars) is required.'); continue; }
        if (!parseIsoDate(hireDate)) { fail('hireDate must use YYYY-MM-DD format.'); continue; }
        if (!Number.isFinite(roundedSalary) || roundedSalary <= 0 || roundedSalary > 99999999.99) {
          fail('salary must be between 0.01 and 99999999.99.');
          continue;
        }
        const departmentId = deptCode ? deptByCode.get(deptCode) : null;
        if (deptCode && !departmentId) { fail(`Unknown departmentCode: ${deptCode}.`); continue; }
        if (seenIds.has(employeeId.toUpperCase())) { fail(`Duplicate employeeId: ${employeeId}.`); continue; }
        if (seenEmails.has(email)) { fail(`Duplicate email: ${email}.`); continue; }

        try {
          await INSERT.into(DbEmployees).entries({
            ID: cds.utils.uuid(),
            employeeId,
            firstName,
            lastName,
            email,
            role,
            status: 'Active',
            hireDate,
            salary: roundedSalary,
            currency_code: 'USD',
            department_ID: departmentId || null,
          });
          seenIds.add(employeeId.toUpperCase());
          seenEmails.add(email);
          importedCount++;
        } catch {
          fail('Database insert failed.');
        }
      }

      if (importedCount > 0) {
        await recordAudit(
          req,
          'BULK_IMPORTED',
          'Employees',
          'BULK_CSV',
          `Bulk CSV imported ${importedCount}/${parsed.rows.length} employee(s) (${errors.length} skipped)`
        );
      }

      return {
        totalRows: parsed.rows.length,
        importedCount,
        skippedCount: errors.length,
        errors,
      };
    });

    // PerformanceReviews (draft-enabled) validation & workflow
    const validateReviewDraftFields = (req) => {
      const data = req.data;
      if (data.period !== undefined && data.period !== null && !String(data.period).trim()) {
        return req.error(400, 'Review period cannot be empty.');
      }
      if (data.rating !== undefined && data.rating !== null) {
        const rating = Number(data.rating);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
          return req.error(400, 'Rating must be an integer between 1 and 5.');
        }
      }
      if (data.status !== undefined && data.status !== null && data.status !== 'Draft') {
        return req.error(400, 'Use submit or complete actions to change review status.');
      }
    };

    this.before(['CREATE', 'UPDATE'], PerformanceReviews.drafts, validateReviewDraftFields);

    this.before('EDIT', PerformanceReviews, async (req) => {
      const id = extractId(req.params[0]) || req.data.ID;
      const existing = await SELECT.one.from(DbPerformanceReviews).columns('ID', 'status').where({ ID: id });
      if (existing && existing.status !== 'Draft') {
        return req.error(409, `Cannot edit a ${existing.status.toLowerCase()} performance review.`);
      }
    });

    this.before(['CREATE', 'UPDATE'], PerformanceReviews, async (req) => {
      const invalid = validateReviewDraftFields(req);
      if (invalid) return invalid;
      if (req.event === 'UPDATE') {
        const id = extractId(req.params[0]) || req.data.ID;
        const existing = await SELECT.one.from(DbPerformanceReviews).columns('ID', 'status').where({ ID: id });
        if (existing && existing.status !== 'Draft') {
          return req.error(409, `Cannot modify a ${existing.status.toLowerCase()} performance review.`);
        }
      }
    });

    this.before('DELETE', PerformanceReviews, async (req) => {
      const id = extractId(req.params[0]) || req.data.ID;
      const existing = await SELECT.one.from(DbPerformanceReviews).columns('ID', 'status').where({ ID: id });
      if (existing && existing.status !== 'Draft') {
        return req.error(409, `Cannot delete a ${existing.status.toLowerCase()} performance review.`);
      }
    });

    this.before('SAVE', PerformanceReviews, async (req) => {
      const data = req.data;
      const id = extractId(req.params[0]) || data.ID;
      if (id) {
        const existing = await SELECT.one.from(DbPerformanceReviews).columns('ID', 'status').where({ ID: id });
        if (existing && existing.status !== 'Draft') {
          return req.error(409, `Cannot modify a ${existing.status.toLowerCase()} performance review.`);
        }
      }
      if (data.status !== undefined && data.status !== null && data.status !== 'Draft') {
        return req.error(400, 'Use submit or complete actions to change review status.');
      }
      if (!data.employee_ID) return req.error(400, 'Employee is required.');
      if (!data.reviewer_ID) return req.error(400, 'Reviewer is required.');
      if (!data.period || !String(data.period).trim()) return req.error(400, 'Review period is required.');
      if (data.rating !== undefined && data.rating !== null) {
        const rating = Number(data.rating);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
          return req.error(400, 'Rating must be an integer between 1 and 5.');
        }
      }
      if (data.employee_ID === data.reviewer_ID) {
        return req.error(400, 'Reviewer must be different from the employee being reviewed.');
      }
      const [emp, rev] = await Promise.all([
        SELECT.one.from(DbEmployees).columns('ID').where({ ID: data.employee_ID }),
        SELECT.one.from(DbEmployees).columns('ID').where({ ID: data.reviewer_ID }),
      ]);
      if (!emp) return req.error(400, `Employee ${data.employee_ID} does not exist.`);
      if (!rev) return req.error(400, `Reviewer ${data.reviewer_ID} does not exist.`);
    });

    this.on('submit', PerformanceReviews.drafts, (req) =>
      req.error(409, 'Activate the draft before submitting.')
    );
    this.on('complete', PerformanceReviews.drafts, (req) =>
      req.error(409, 'Activate the draft before completing.')
    );

    this.on('submit', PerformanceReviews, async (req) => {
      const id = extractId(req.params[0]);
      const current = await SELECT.one.from(DbPerformanceReviews).where({ ID: id });
      if (!current) return req.error(404, 'Performance review not found.');
      if (current.status !== 'Draft') {
        return req.error(409, `Review is already ${current.status}.`);
      }
      const rating = Number(current.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return req.error(400, 'A rating between 1 and 5 is required before submitting.');
      }
      if (!String(current.summary || '').trim()) {
        return req.error(400, 'A review summary is required before submitting.');
      }

      const affected = await UPDATE(DbPerformanceReviews)
        .set({ status: 'Submitted' })
        .where({ ID: id, status: 'Draft' });
      if (!affected) return req.error(409, 'Review status changed concurrently; please retry.');

      await recordAudit(req, 'REVIEW_SUBMITTED', 'PerformanceReviews', id, `Submitted ${current.period} review (rating ${rating})`);
      const updated = await SELECT.one.from(PerformanceReviews).where({ ID: id });
      return updated ? { ...updated, IsActiveEntity: true } : updated;
    });

    this.on('complete', PerformanceReviews, async (req) => {
      const id = extractId(req.params[0]);
      const current = await SELECT.one.from(DbPerformanceReviews).where({ ID: id });
      if (!current) return req.error(404, 'Performance review not found.');
      if (current.status !== 'Submitted') {
        return req.error(409, 'Only Submitted reviews can be completed.');
      }

      const affected = await UPDATE(DbPerformanceReviews)
        .set({ status: 'Completed' })
        .where({ ID: id, status: 'Submitted' });
      if (!affected) return req.error(409, 'Review status changed concurrently; please retry.');

      const emp = await SELECT.one.from(DbEmployees).columns('employeeId').where({ ID: current.employee_ID });
      await recordAudit(req, 'REVIEW_COMPLETED', 'PerformanceReviews', id, `Completed ${current.period} review for ${emp?.employeeId || current.employee_ID}`);
      const payload = {
        reviewId: id,
        employeeId: emp?.employeeId || null,
        period: current.period,
        rating: current.rating,
        actor: req.user?.id || 'anonymous',
      };
      req.on('succeeded', () => this.emit('ReviewCompleted', payload));
      const updated = await SELECT.one.from(PerformanceReviews).where({ ID: id });
      return updated ? { ...updated, IsActiveEntity: true } : updated;
    });

    await super.init();
  }
};
