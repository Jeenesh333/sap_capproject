const cds = require('@sap/cds');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DAY_MS = 24 * 60 * 60 * 1000;

function extractId(param) {
  return typeof param === 'object' && param !== null ? param.ID : param;
}

function parseIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : d;
}

function round2(value) {
  return Math.round(Number(value) * 100) / 100;
}

module.exports = class EmployeeService extends cds.ApplicationService {
  async init() {
    const { Departments, Employees, LeaveRequests } = this.entities;
    const {
      Departments: DbDepartments,
      Employees: DbEmployees,
      LeaveRequests: DbLeaveRequests,
      AuditLogs: DbAuditLogs,
    } = cds.entities('ems');

    const recordAudit = (req, action, entityName, entityId, details) =>
      INSERT.into(DbAuditLogs).entries({
        actor: req.user?.id || 'anonymous',
        action,
        entityName,
        entityId: String(entityId),
        details,
      });

    this.after('READ', Employees, (results) => {
      if (!results) return;
      const rows = Array.isArray(results) ? results : [results];
      for (const row of rows) {
        if (row.firstName || row.lastName) {
          row.fullName = [row.firstName, row.lastName].filter(Boolean).join(' ');
        }
      }
    });

    this.before(['CREATE', 'UPDATE'], Employees, async (req) => {
      const data = req.data;

      if (data.email !== undefined && !EMAIL_RE.test(String(data.email).trim())) {
        return req.error(400, 'Please provide a valid email address.');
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
    });

    this.after('CREATE', Employees, async (result, req) => {
      if (!result?.ID) return;
      await recordAudit(
        req,
        'EMPLOYEE_CREATED',
        'Employees',
        result.ID,
        `Created ${result.employeeId || result.ID} (${result.role})`
      );
    });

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
        return req.error(400, 'Use the approve or decline action to change leave status.');
      }
      if (existing.status !== 'Pending') {
        return req.error(409, `Cannot modify a ${existing.status.toLowerCase()} leave request.`);
      }
      await validateLeaveRequest(req, existing);
    });

    const validateLeaveRequest = async (req, existing) => {
      const employeeId = req.data.employee_ID ?? existing?.employee_ID;
      const startStr = req.data.startDate ?? existing?.startDate;
      const endStr = req.data.endDate ?? existing?.endDate;

      if (!employeeId) return req.error(400, 'Employee is required.');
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

      req.data.days = Math.floor((end - start) / DAY_MS) + 1;
    };

    const transitionLeave = async (req, nextStatus) => {
      const id = extractId(req.params[0]);
      const current = await SELECT.one.from(DbLeaveRequests).where({ ID: id });
      if (!current) return req.error(404, 'Leave request not found.');
      if (current.status !== 'Pending') {
        return req.error(409, `Leave request is already ${current.status}.`);
      }

      const note = req.data.note?.trim() || null;
      await UPDATE(DbLeaveRequests).set({ status: nextStatus, reviewerNote: note }).where({ ID: id });
      await recordAudit(
        req,
        nextStatus === 'Approved' ? 'LEAVE_APPROVED' : 'LEAVE_DECLINED',
        'LeaveRequests',
        id,
        `Status set to ${nextStatus}${note ? `: ${note}` : ''}`
      );
      return SELECT.one.from(LeaveRequests).where({ ID: id });
    };

    this.on('approve', LeaveRequests, (req) => transitionLeave(req, 'Approved'));
    this.on('decline', LeaveRequests, (req) => transitionLeave(req, 'Rejected'));

    this.on('promote', Employees, async (req) => {
      const id = extractId(req.params[0]);
      const current = await SELECT.one.from(DbEmployees).where({ ID: id });
      if (!current) return req.error(404, 'Employee not found.');
      if (current.status === 'Terminated') {
        return req.error(409, 'Cannot promote a terminated employee.');
      }

      const newRole = req.data.newRole?.trim();
      const newSalary = Number(req.data.newSalary);
      if (!newRole) return req.error(400, 'New role is required.');
      if (!Number.isFinite(newSalary) || newSalary <= 0) {
        return req.error(400, 'New salary must be greater than zero.');
      }
      if (newSalary < Number(current.salary)) {
        return req.error(400, 'New salary cannot be lower than current salary.');
      }

      const roundedSalary = round2(newSalary);
      await UPDATE(DbEmployees).set({ role: newRole, salary: roundedSalary }).where({ ID: id });
      await recordAudit(
        req,
        'EMPLOYEE_PROMOTED',
        'Employees',
        id,
        `${current.role} (${current.salary}) -> ${newRole} (${roundedSalary})`
      );
      return SELECT.one.from(Employees).where({ ID: id });
    });

    this.on('departmentSummary', async () => {
      const [departments, employees] = await Promise.all([
        SELECT.from(Departments).orderBy('code'),
        SELECT.from(Employees).columns('department_ID', 'status', 'salary'),
      ]);

      return departments.map((dept) => {
        const members = employees.filter((e) => e.department_ID === dept.ID && e.status !== 'Terminated');
        const activeCount = members.filter((e) => e.status === 'Active').length;
        const totalSalary = round2(members.reduce((sum, e) => sum + Number(e.salary || 0), 0));
        const budget = round2(dept.budget || 0);

        return {
          departmentCode: dept.code,
          departmentName: dept.name,
          headcount: members.length,
          activeCount,
          totalSalary,
          budget,
          remainingBudget: round2(budget - totalSalary),
        };
      });
    });

    await super.init();
  }
};
