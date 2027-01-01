const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const cds = require('@sap/cds');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const ENG_ID = '11111111-1111-4111-8111-111111111101';
const HR_ID = '11111111-1111-4111-8111-111111111102';
const FIN_ID = '11111111-1111-4111-8111-111111111103';
const MAYA_ID = '22222222-2222-4222-8222-222222222202';
const LIAM_ID = '22222222-2222-4222-8222-222222222203';
const PENDING_LEAVE_ID = '33333333-3333-4333-8333-333333333301';

const AUTH = {
  hr: `Basic ${Buffer.from('hr:hr').toString('base64')}`,
  manager: `Basic ${Buffer.from('manager:manager').toString('base64')}`,
  employee: `Basic ${Buffer.from('employee:employee').toString('base64')}`,
};

let server;
let rootUrl;
let baseUrl;
let createdEmployeeId;
let prevNorthwindMock;
const emittedEvents = [];

async function api(method, urlPath, { body, auth } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) headers.Authorization = auth;

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: Object.keys(headers).length ? headers : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = text && isJson ? JSON.parse(text) : text || null;
  return { status: res.status, data };
}

describe('EMS EmployeeService API', () => {
  before(async () => {
    prevNorthwindMock = process.env.NORTHWIND_MOCK;
    process.env.NORTHWIND_MOCK = 'true';
    process.chdir(PROJECT_ROOT);
    cds.root = PROJECT_ROOT;
    cds.env.server.shutdown_on_uncaught_errors = false;
    cds.env.requires.db = { kind: 'sqlite', credentials: { url: ':memory:' } };
    const db = await cds.deploy('*').to('db', { silent: true });
    cds.db = db;
    const startServer = require('../srv/server');
    server = await startServer({ port: 0, root: PROJECT_ROOT });
    const empSrv = cds.services.EmployeeService;
    if (empSrv) {
      empSrv.on('EmployeePromoted', (msg) => emittedEvents.push({ event: 'EmployeePromoted', data: msg.data }));
      empSrv.on('LeaveStatusChanged', (msg) => emittedEvents.push({ event: 'LeaveStatusChanged', data: msg.data }));
    }
    const addr = server.address();
    rootUrl = `http://127.0.0.1:${addr.port}`;
    baseUrl = `${rootUrl}/api/ems`;
  });

  after(async () => {
    if (prevNorthwindMock === undefined) delete process.env.NORTHWIND_MOCK;
    else process.env.NORTHWIND_MOCK = prevNorthwindMock;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (cds.db?.disconnect) {
      await cds.db.disconnect();
    }
  });

  it('serves the EMS web dashboard HTML at / and Fiori Elements app at /employees/webapp/index.html', async () => {
    const res = await fetch(`${rootUrl}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('EMS — Employee Management System'));
    assert.ok(html.includes('employees-table'));
    assert.ok(html.includes('emp-search-input'));
    assert.ok(html.includes('export-csv-btn'));
    assert.ok(html.includes('balance-emp-select'));
    assert.ok(html.includes('tab-salary-history'));
    assert.ok(html.includes('salary-history-tbody'));
    assert.ok(html.includes("replace(/'/g, \"''\")"));
    assert.ok(html.includes('loadSeq'));

    for (const asset of ['index.html', 'manifest.json', 'Component.js', 'i18n/i18n.properties']) {
      const assetRes = await fetch(`${rootUrl}/employees/webapp/${asset}`);
      assert.equal(assetRes.status, 200, `expected 200 for /employees/webapp/${asset}`);
    }

    const metaRes = await fetch(`${baseUrl}/$metadata`, { headers: { Authorization: AUTH.employee } });
    assert.equal(metaRes.status, 200);
    const metadataXml = await metaRes.text();
    assert.doesNotMatch(metadataXml, /\{i18n>/);
    assert.doesNotMatch(metadataXml, /\{\{/);
    assert.match(metadataXml, /Core\.OperationAvailable/);
  });

  it('rejects unauthenticated requests with 401', async () => {
    const { status } = await api('GET', '/Employees');
    assert.equal(status, 401);
  });

  it('lists seeded employees with virtual fullName and statusCriticality for authenticated users', async () => {
    const { status, data } = await api('GET', '/Employees?$orderby=employeeId', { auth: AUTH.employee });
    assert.equal(status, 200);
    assert.equal(data.value.length, 5);
    assert.equal(data.value[0].fullName, 'Aarav Sharma');
    assert.equal(data.value[0].statusCriticality, 3); // Active
    assert.equal(data.value[0].isActiveForAction, true);
    assert.equal(data.value[4].statusCriticality, 2); // OnLeave

    const leaves = await api('GET', '/LeaveRequests', { auth: AUTH.employee });
    assert.equal(leaves.status, 200);
    const pending = leaves.data.value.find((l) => l.status === 'Pending');
    const approved = leaves.data.value.find((l) => l.status === 'Approved');
    const rejected = leaves.data.value.find((l) => l.status === 'Rejected');
    assert.equal(pending.statusCriticality, 2);
    assert.equal(pending.isPendingAction, true);
    assert.equal(approved.statusCriticality, 3);
    assert.equal(approved.isPendingAction, false);
    assert.equal(rejected.statusCriticality, 1);
    assert.equal(rejected.isPendingAction, false);

    // Verify native CDS case expression works across $select, $expand, $filter, and $orderby
    const selected = await api('GET', '/Employees?$select=ID,statusCriticality&$orderby=statusCriticality asc', {
      auth: AUTH.employee,
    });
    assert.equal(selected.status, 200);
    assert.equal(selected.data.value[0].statusCriticality, 2); // OnLeave sorted first
    assert.equal(selected.data.value[4].statusCriticality, 3);

    const filtered = await api('GET', '/Employees?$filter=statusCriticality%20eq%202', { auth: AUTH.employee });
    assert.equal(filtered.status, 200);
    assert.equal(filtered.data.value.length, 1);
    assert.equal(filtered.data.value[0].employeeId, 'EMP-1005');

    const expanded = await api('GET', '/Employees?$expand=leaveRequests&$filter=employeeId%20eq%20%27EMP-1002%27', {
      auth: AUTH.employee,
    });
    assert.equal(expanded.status, 200);
    assert.equal(expanded.data.value[0].leaveRequests[0].statusCriticality, 2);

    const singleEmp = await api('GET', `/Employees(${MAYA_ID})?$select=ID,fullName,statusCriticality`, {
      auth: AUTH.employee,
    });
    assert.equal(singleEmp.status, 200);
    assert.equal(singleEmp.data.fullName, 'Maya Patel');
    assert.equal(singleEmp.data.statusCriticality, 3);

    // Native CDS fullName expression supports $filter and $orderby directly in SQL
    const byName = await api('GET', "/Employees?$filter=fullName%20eq%20'Aarav%20Sharma'", { auth: AUTH.employee });
    assert.equal(byName.status, 200);
    assert.equal(byName.data.value.length, 1);
    assert.equal(byName.data.value[0].employeeId, 'EMP-1001');

    const sortedDesc = await api('GET', '/Employees?$select=fullName&$orderby=fullName%20desc', {
      auth: AUTH.employee,
    });
    assert.equal(sortedDesc.status, 200);
    assert.equal(sortedDesc.data.value[0].fullName, 'Sofia Chen');
  });

  it('enforces role-based authorization on privileged operations', async () => {
    const empCreate = await api('POST', '/Employees', {
      auth: AUTH.employee,
      body: {
        employeeId: 'EMP-9999',
        firstName: 'No',
        lastName: 'Access',
        email: 'no.access@example.com',
        role: 'Intern',
        hireDate: '2026-01-01',
        salary: 40000,
        department_ID: ENG_ID,
      },
    });
    assert.equal(empCreate.status, 403);

    const empApprove = await api('POST', `/LeaveRequests(${PENDING_LEAVE_ID})/EmployeeService.approve`, {
      auth: AUTH.employee,
      body: { note: 'Self approve' },
    });
    assert.equal(empApprove.status, 403);

    const empSummary = await api('GET', '/departmentSummary()', { auth: AUTH.employee });
    assert.equal(empSummary.status, 403);

    const empUpcoming = await api('GET', '/upcomingLeaves(daysAhead=30)', { auth: AUTH.employee });
    assert.equal(empUpcoming.status, 403);

    const empConflicts = await api('GET', '/leaveConflictsSummary(daysAhead=30)', { auth: AUTH.employee });
    assert.equal(empConflicts.status, 403);

    const mgrPromote = await api('POST', `/Employees(${MAYA_ID})/EmployeeService.promote`, {
      auth: AUTH.manager,
      body: { newRole: 'Staff Engineer', newSalary: 130000 },
    });
    assert.equal(mgrPromote.status, 403);

    const mgrTransfer = await api('POST', `/Employees(${MAYA_ID})/EmployeeService.transfer`, {
      auth: AUTH.manager,
      body: { newDepartment: FIN_ID, reason: 'Reorg' },
    });
    assert.equal(mgrTransfer.status, 403);

    const mgrTerminate = await api('POST', `/Employees(${MAYA_ID})/EmployeeService.terminate`, {
      auth: AUTH.manager,
      body: { reason: 'Test' },
    });
    assert.equal(mgrTerminate.status, 403);

    const mgrAudit = await api('GET', '/AuditLogs', { auth: AUTH.manager });
    assert.equal(mgrAudit.status, 403);

    const empSalaryHistory = await api('GET', '/SalaryHistory', { auth: AUTH.employee });
    assert.equal(empSalaryHistory.status, 403);

    const mgrSalaryHistory = await api('GET', '/SalaryHistory', { auth: AUTH.manager });
    assert.equal(mgrSalaryHistory.status, 403);

    const empCsv = await api('GET', '/exportEmployeesCsv()', { auth: AUTH.employee });
    assert.equal(empCsv.status, 403);
  });

  it('validates department fields and blocks deleting occupied departments', async () => {
    const negBudget = await api('POST', '/Departments', {
      auth: AUTH.hr,
      body: { code: 'BAD', name: 'Bad Dept', budget: -500 },
    });
    assert.equal(negBudget.status, 400);

    const blankCode = await api('POST', '/Departments', {
      auth: AUTH.hr,
      body: { code: '   ', name: 'No Code', budget: 1000 },
    });
    assert.equal(blankCode.status, 400);

    const deleteOccupied = await api('DELETE', `/Departments(${ENG_ID})`, { auth: AUTH.hr });
    assert.equal(deleteOccupied.status, 409);
  });

  it('creates a valid employee as HRAdmin and rejects invalid fields or Terminated status', async () => {
    const badEmail = await api('POST', '/Employees', {
      auth: AUTH.hr,
      body: {
        employeeId: 'EMP-9001',
        firstName: 'Test',
        lastName: 'User',
        email: 'not-an-email',
        role: 'Engineer',
        hireDate: '2026-01-10',
        salary: 70000,
        department_ID: ENG_ID,
      },
    });
    assert.equal(badEmail.status, 400);

    const badSalary = await api('POST', '/Employees', {
      auth: AUTH.hr,
      body: {
        employeeId: 'EMP-9002',
        firstName: 'Test',
        lastName: 'User',
        email: 'bad.salary@example.com',
        role: 'Engineer',
        hireDate: '2026-01-10',
        salary: -10,
        department_ID: ENG_ID,
      },
    });
    assert.equal(badSalary.status, 400);

    const badHireDate = await api('POST', '/Employees', {
      auth: AUTH.hr,
      body: {
        employeeId: 'EMP-9003',
        firstName: 'Test',
        lastName: 'User',
        email: 'bad.date@example.com',
        role: 'Engineer',
        hireDate: '2026-02-30',
        salary: 70000,
        department_ID: ENG_ID,
      },
    });
    assert.equal(badHireDate.status, 400);

    const badStatus = await api('POST', '/Employees', {
      auth: AUTH.hr,
      body: {
        employeeId: 'EMP-9004',
        firstName: 'Test',
        lastName: 'User',
        email: 'bad.status@example.com',
        role: 'Engineer',
        status: 'Terminated',
        hireDate: '2026-01-10',
        salary: 70000,
        department_ID: ENG_ID,
      },
    });
    assert.equal(badStatus.status, 400);

    const ok = await api('POST', '/Employees', {
      auth: AUTH.hr,
      body: {
        employeeId: 'EMP-1006',
        firstName: 'Priya',
        lastName: 'Nair',
        email: 'priya.nair@example.com',
        role: 'QA Engineer',
        hireDate: '2026-05-01',
        salary: 80000,
        department_ID: ENG_ID,
      },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.status, 'Active');
    assert.equal(ok.data.fullName, 'Priya Nair');
    createdEmployeeId = ok.data.ID;

    const directTerminate = await api('PATCH', `/Employees(${createdEmployeeId})`, {
      auth: AUTH.hr,
      body: { status: 'Terminated' },
    });
    assert.equal(directTerminate.status, 400);
  });

  it('computes leave days and rejects invalid ranges, overlaps, and status patching', async () => {
    const badRange = await api('POST', '/LeaveRequests', {
      auth: AUTH.employee,
      body: {
        employee_ID: LIAM_ID,
        type: 'Annual',
        startDate: '2026-12-10',
        endDate: '2026-12-08',
        reason: 'Invalid range',
      },
    });
    assert.equal(badRange.status, 400);

    const overlap = await api('POST', '/LeaveRequests', {
      auth: AUTH.employee,
      body: {
        employee_ID: MAYA_ID,
        type: 'Annual',
        startDate: '2026-12-29',
        endDate: '2026-12-31',
        reason: 'Overlaps seeded request',
      },
    });
    assert.equal(overlap.status, 409);

    const created = await api('POST', '/LeaveRequests', {
      auth: AUTH.employee,
      body: {
        employee_ID: LIAM_ID,
        type: 'Annual',
        startDate: '2027-01-04',
        endDate: '2027-01-06',
        reason: 'Short break',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.days, 3);
    assert.equal(created.data.status, 'Pending');

    const patchStatus = await api('PATCH', `/LeaveRequests(${created.data.ID})`, {
      auth: AUTH.employee,
      body: { status: 'Approved' },
    });
    assert.equal(patchStatus.status, 400);

    // Explicit null for type/dates/employee must be rejected instead of falling back to existing values
    const patchNullType = await api('PATCH', `/LeaveRequests(${created.data.ID})`, {
      auth: AUTH.employee,
      body: { type: null },
    });
    assert.equal(patchNullType.status, 400);

    // Pending annual leave must reduce remainingDays in employeeLeaveBalance
    const balanceWithPending = await api('GET', `/employeeLeaveBalance(employeeId='EMP-1003',year=2027)`, {
      auth: AUTH.employee,
    });
    assert.equal(balanceWithPending.status, 200);
    assert.equal(balanceWithPending.data.pendingDays, 3);
    assert.equal(balanceWithPending.data.remainingDays, 17);

    // Extending this pending request should exclude its own 3 days from the 20-day allowance
    const extended = await api('PATCH', `/LeaveRequests(${created.data.ID})`, {
      auth: AUTH.employee,
      body: { endDate: '2027-01-23' }, // 20 days total (exact allowance)
    });
    assert.equal(extended.status, 200);
    assert.equal(extended.data.days, 20);

    // Exceeding the 20-day annual leave allowance must fail with 409
    const overAllowance = await api('POST', '/LeaveRequests', {
      auth: AUTH.employee,
      body: {
        employee_ID: LIAM_ID,
        type: 'Annual',
        startDate: '2027-02-01',
        endDate: '2027-02-01',
        reason: '1 day over annual limit',
      },
    });
    assert.equal(overAllowance.status, 409);

    // Reassigning the 20-day pending leave to Aarav works only if Aarav has allowance;
    // try after adding a 5-day leave for Aarav to verify target employee balance is checked
    const aaravId = '22222222-2222-4222-8222-222222222201';
    const aaravLeave = await api('POST', '/LeaveRequests', {
      auth: AUTH.employee,
      body: {
        employee_ID: aaravId,
        type: 'Annual',
        startDate: '2027-06-01',
        endDate: '2027-06-05',
        reason: 'Summer trip',
      },
    });
    assert.equal(aaravLeave.status, 201);

    const reassignOver = await api('PATCH', `/LeaveRequests(${created.data.ID})`, {
      auth: AUTH.employee,
      body: { employee_ID: aaravId },
    });
    assert.equal(reassignOver.status, 409);

    // Cancel the pending 20-day request and verify dates and balance are freed
    const cancelled = await api('POST', `/LeaveRequests(${created.data.ID})/EmployeeService.cancel`, {
      auth: AUTH.employee,
      body: { reason: 'Plans changed' },
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.data.status, 'Cancelled');
    assert.equal(cancelled.data.statusCriticality, 0);
    assert.equal(cancelled.data.reviewerNote, 'Plans changed');

    const repeatCancel = await api('POST', `/LeaveRequests(${created.data.ID})/EmployeeService.cancel`, {
      auth: AUTH.employee,
      body: { reason: 'Again' },
    });
    assert.equal(repeatCancel.status, 409);

    // After cancelling the 20-day pending leave, full allowance is restored
    const balanceAfterCancel = await api('GET', `/employeeLeaveBalance(employeeId='EMP-1003',year=2027)`, {
      auth: AUTH.employee,
    });
    assert.equal(balanceAfterCancel.status, 200);
    assert.equal(balanceAfterCancel.data.pendingDays, 0);
    assert.equal(balanceAfterCancel.data.remainingDays, 20);

    const rebook = await api('POST', '/LeaveRequests', {
      auth: AUTH.employee,
      body: {
        employee_ID: LIAM_ID,
        type: 'Annual',
        startDate: '2027-01-04',
        endDate: '2027-01-06',
        reason: 'Rebooked after cancellation',
      },
    });
    assert.equal(rebook.status, 201);
  });

  it('approves a pending leave request as Manager and blocks repeated transitions', async () => {
    const approved = await api('POST', `/LeaveRequests(${PENDING_LEAVE_ID})/EmployeeService.approve`, {
      auth: AUTH.manager,
      body: { note: 'Enjoy your trip' },
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.data.status, 'Approved');
    assert.equal(approved.data.reviewerNote, 'Enjoy your trip');

    const repeat = await api('POST', `/LeaveRequests(${PENDING_LEAVE_ID})/EmployeeService.decline`, {
      auth: AUTH.manager,
      body: { note: 'Too late' },
    });
    assert.equal(repeat.status, 409);

    const editApproved = await api('PATCH', `/LeaveRequests(${PENDING_LEAVE_ID})`, {
      auth: AUTH.employee,
      body: { reason: 'Changed after approval' },
    });
    assert.equal(editApproved.status, 409);

    const cancelApproved = await api('POST', `/LeaveRequests(${PENDING_LEAVE_ID})/EmployeeService.cancel`, {
      auth: AUTH.employee,
      body: { reason: 'Too late to cancel' },
    });
    assert.equal(cancelApproved.status, 409);

    // Decline happy-path emits LeaveStatusChanged with Rejected
    const toDecline = await api('POST', '/LeaveRequests', {
      auth: AUTH.employee,
      body: {
        employee_ID: LIAM_ID,
        type: 'Unpaid',
        startDate: '2027-04-01',
        endDate: '2027-04-01',
        reason: 'Decline test',
      },
    });
    assert.equal(toDecline.status, 201);
    const declined = await api('POST', `/LeaveRequests(${toDecline.data.ID})/EmployeeService.decline`, {
      auth: AUTH.manager,
      body: { note: 'Coverage conflict' },
    });
    assert.equal(declined.status, 200);
    assert.equal(declined.data.status, 'Rejected');
    assert.equal(declined.data.statusCriticality, 1);
  });

  it('returns employeeLeaveBalance and upcomingLeaves analytics', async () => {
    const balance = await api('GET', `/employeeLeaveBalance(employeeId='EMP-1002',year=2026)`, {
      auth: AUTH.employee,
    });
    assert.equal(balance.status, 200);
    assert.equal(balance.data.annualAllowance, 20);
    assert.equal(balance.data.usedApprovedDays, 3);
    assert.equal(balance.data.remainingDays, 17);

    const badYear = await api('GET', `/employeeLeaveBalance(employeeId='EMP-1002',year=1990)`, {
      auth: AUTH.employee,
    });
    assert.equal(badYear.status, 400);

    const badDays = await api('GET', '/leaveConflictsSummary(daysAhead=0)', { auth: AUTH.manager });
    assert.equal(badDays.status, 400);

    // Use relative future UTC dates so analytics tests never expire as the calendar advances
    const aaravId = '22222222-2222-4222-8222-222222222201';
    const d1 = new Date();
    const startDate = new Date(Date.UTC(d1.getUTCFullYear(), d1.getUTCMonth(), d1.getUTCDate() + 5)).toISOString().slice(0, 10);
    const endDate = new Date(Date.UTC(d1.getUTCFullYear(), d1.getUTCMonth(), d1.getUTCDate() + 6)).toISOString().slice(0, 10);
    let c1;
    let c2;
    try {
      c1 = await api('POST', '/LeaveRequests', {
        auth: AUTH.employee,
        body: { employee_ID: aaravId, type: 'Sick', startDate, endDate, reason: 'Conflict test 1' },
      });
      c2 = await api('POST', '/LeaveRequests', {
        auth: AUTH.employee,
        body: { employee_ID: MAYA_ID, type: 'Sick', startDate, endDate, reason: 'Conflict test 2' },
      });
      assert.equal(c1.status, 201);
      assert.equal(c2.status, 201);

      const approvedFuture = await api('POST', `/LeaveRequests(${c2.data.ID})/EmployeeService.approve`, {
        auth: AUTH.manager,
        body: { note: 'Upcoming test' },
      });
      assert.equal(approvedFuture.status, 200);

      const upcoming = await api('GET', '/upcomingLeaves(daysAhead=30)', { auth: AUTH.manager });
      assert.equal(upcoming.status, 200);
      assert.ok(upcoming.data.value.some((item) => item.employeeId === 'EMP-1002' && item.startDate === startDate));

      const conflicts = await api('GET', '/leaveConflictsSummary(daysAhead=14)', { auth: AUTH.manager });
      assert.equal(conflicts.status, 200);
      const hit = conflicts.data.value.find((c) => c.departmentCode === 'ENG' && c.startDate === startDate);
      assert.ok(hit);
      assert.equal(hit.employeeCount, 2);
      assert.equal(hit.severity, 'High');
      assert.equal(hit.overlapDays, 2);

      const conflictsHr = await api('GET', '/leaveConflictsSummary(daysAhead=14)', { auth: AUTH.hr });
      assert.equal(conflictsHr.status, 200);
    } finally {
      if (c1?.data?.ID) {
        await api('POST', `/LeaveRequests(${c1.data.ID})/EmployeeService.cancel`, {
          auth: AUTH.employee,
          body: { reason: 'cleanup' },
        });
      }
      if (c2?.data?.ID) {
        await api('DELETE', `/LeaveRequests(${c2.data.ID})`, { auth: AUTH.hr });
      }
    }
  });

  it('promotes an employee as HRAdmin and rejects pay cuts', async () => {
    const eventsBefore = emittedEvents.length;
    const payCut = await api('POST', `/Employees(${MAYA_ID})/EmployeeService.promote`, {
      auth: AUTH.hr,
      body: { newRole: 'Staff Engineer', newSalary: 90000 },
    });
    assert.equal(payCut.status, 400);
    assert.equal(emittedEvents.length, eventsBefore, 'failed promote must not emit events');

    const promoted = await api('POST', `/Employees(${MAYA_ID})/EmployeeService.promote`, {
      auth: AUTH.hr,
      body: { newRole: 'Staff Backend Engineer', newSalary: 130000 },
    });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.data.role, 'Staff Backend Engineer');
    assert.equal(Number(promoted.data.salary), 130000);
  });

  it('transfers an employee between departments and rejects same-department transfer', async () => {
    const sameDept = await api('POST', `/Employees(${createdEmployeeId})/EmployeeService.transfer`, {
      auth: AUTH.hr,
      body: { newDepartment: ENG_ID, reason: 'No-op' },
    });
    assert.equal(sameDept.status, 409);

    const transferred = await api('POST', `/Employees(${createdEmployeeId})/EmployeeService.transfer`, {
      auth: AUTH.hr,
      body: { newDepartment: HR_ID, reason: 'QA automation rotation' },
    });
    assert.equal(transferred.status, 200);
    assert.equal(transferred.data.department_ID, HR_ID);
  });

  it('terminates an employee and auto-declines open pending leave requests', async () => {
    const leave = await api('POST', '/LeaveRequests', {
      auth: AUTH.employee,
      body: {
        employee_ID: createdEmployeeId,
        type: 'Annual',
        startDate: '2027-02-01',
        endDate: '2027-02-03',
        reason: 'Future trip',
      },
    });
    assert.equal(leave.status, 201);

    const terminated = await api('POST', `/Employees(${createdEmployeeId})/EmployeeService.terminate`, {
      auth: AUTH.hr,
      body: { reason: 'End of contract' },
    });
    assert.equal(terminated.status, 200);
    assert.equal(terminated.data.status, 'Terminated');
    assert.equal(terminated.data.statusCriticality, 1);
    assert.equal(terminated.data.isActiveForAction, false);

    const updatedLeave = await api('GET', `/LeaveRequests(${leave.data.ID})`, { auth: AUTH.hr });
    assert.equal(updatedLeave.data.status, 'Rejected');
    assert.equal(updatedLeave.data.reviewerNote, 'Auto-declined due to employee termination');

    const repeatTerm = await api('POST', `/Employees(${createdEmployeeId})/EmployeeService.terminate`, {
      auth: AUTH.hr,
      body: { reason: 'Again' },
    });
    assert.equal(repeatTerm.status, 409);

    const blockedLeave = await api('POST', '/LeaveRequests', {
      auth: AUTH.employee,
      body: {
        employee_ID: createdEmployeeId,
        type: 'Sick',
        startDate: '2027-03-01',
        endDate: '2027-03-01',
        reason: 'After offboarding',
      },
    });
    assert.equal(blockedLeave.status, 409);
  });

  it('returns enriched department headcount, average salary, and budget utilization summary', async () => {
    const { status, data } = await api('GET', '/departmentSummary()', { auth: AUTH.manager });
    assert.equal(status, 200);
    const eng = data.value.find((d) => d.departmentCode === 'ENG');
    assert.ok(eng);
    // Aarav (135k), Maya (130k promoted), Noah (95k OnLeave) — Priya was transferred & terminated
    assert.equal(eng.headcount, 3);
    assert.equal(eng.activeCount, 2);
    assert.equal(Number(eng.totalSalary), 360000);
    assert.equal(Number(eng.averageSalary), 120000);
    assert.equal(Number(eng.remainingBudget), 90000);
    assert.equal(Number(eng.budgetUtilizationPct), 80);
  });

  it('exposes unauthenticated /health and /health/ready probes with safe X-Correlation-ID header', async () => {
    const live = await fetch(`${rootUrl}/health`);
    assert.equal(live.status, 200);
    assert.equal((await live.json()).status, 'UP');
    assert.match(live.headers.get('x-correlation-id') || '', /^[0-9a-f-]{36}$/i);

    const ready = await fetch(`${rootUrl}/health/ready`);
    assert.equal(ready.status, 200);
    const body = await ready.json();
    assert.equal(body.status, 'UP');
    assert.equal(body.db, 'UP');
    assert.equal(body.service, 'ems');
    assert.match(ready.headers.get('x-correlation-id') || '', /^[0-9a-f-]{36}$/i);

    const echoed = await fetch(`${rootUrl}/health/ready`, {
      headers: { 'X-Correlation-ID': 'trace-abc-123' },
    });
    assert.equal(echoed.headers.get('x-correlation-id'), 'trace-abc-123');

    const bad = await fetch(`${rootUrl}/health/ready`, {
      headers: { 'X-Correlation-ID': 'bad id with spaces!!!' },
    });
    assert.notEqual(bad.headers.get('x-correlation-id'), 'bad id with spaces!!!');
    assert.match(bad.headers.get('x-correlation-id') || '', /^[0-9a-f-]{36}$/i);

    const tooLong = await fetch(`${rootUrl}/health/ready`, {
      headers: { 'X-Correlation-ID': 'a'.repeat(80) },
    });
    assert.match(tooLong.headers.get('x-correlation-id') || '', /^[0-9a-f-]{36}$/i);
  });

  it('records all audit log entries and SalaryHistory visible to HRAdmin', async () => {
    const { status, data } = await api('GET', '/AuditLogs', { auth: AUTH.hr });
    assert.equal(status, 200);

    const byAction = new Map(data.value.map((entry) => [entry.action, entry]));
    assert.equal(byAction.get('EMPLOYEE_CREATED')?.actor, 'hr');
    assert.equal(byAction.get('LEAVE_APPROVED')?.actor, 'manager');
    assert.equal(byAction.get('LEAVE_CANCELLED')?.actor, 'employee');
    assert.equal(byAction.get('EMPLOYEE_PROMOTED')?.actor, 'hr');
    assert.equal(byAction.get('EMPLOYEE_TRANSFERRED')?.actor, 'hr');
    assert.equal(byAction.get('EMPLOYEE_TERMINATED')?.actor, 'hr');

    const history = await api('GET', '/SalaryHistory', { auth: AUTH.hr });
    assert.equal(history.status, 200);
    assert.equal(history.data.value.length, 1);
    const entry = history.data.value[0];
    assert.equal(entry.employee_ID, MAYA_ID);
    assert.equal(entry.previousRole, 'Senior Backend Engineer');
    assert.equal(entry.newRole, 'Staff Backend Engineer');
    assert.equal(Number(entry.previousSalary), 115000);
    assert.equal(Number(entry.newSalary), 130000);
    assert.equal(Number(entry.changePct), 13.04);
    assert.equal(entry.changedBy, 'hr');

    const promotedEvt = emittedEvents.find((e) => e.event === 'EmployeePromoted');
    assert.ok(promotedEvt, 'expected EmployeePromoted domain event');
    assert.equal(promotedEvt.data.employeeId, 'EMP-1002');
    assert.equal(Number(promotedEvt.data.newSalary), 130000);
    assert.equal(promotedEvt.data.changedBy, 'hr');

    const approvedEvt = emittedEvents.find(
      (e) => e.event === 'LeaveStatusChanged' && e.data.leaveId === PENDING_LEAVE_ID && e.data.newStatus === 'Approved'
    );
    assert.ok(approvedEvt, 'expected LeaveStatusChanged Approved event');
    assert.equal(approvedEvt.data.previousStatus, 'Pending');
    assert.equal(approvedEvt.data.actor, 'manager');

    const cancelledEvt = emittedEvents.find(
      (e) => e.event === 'LeaveStatusChanged' && e.data.newStatus === 'Cancelled'
    );
    assert.ok(cancelledEvt, 'expected LeaveStatusChanged Cancelled event');
    assert.equal(cancelledEvt.data.actor, 'employee');

    const declinedEvt = emittedEvents.find(
      (e) => e.event === 'LeaveStatusChanged' && e.data.newStatus === 'Rejected' && e.data.note === 'Coverage conflict'
    );
    assert.ok(declinedEvt, 'expected LeaveStatusChanged Rejected event from decline');

    const autoDeclinedEvt = emittedEvents.find(
      (e) =>
        e.event === 'LeaveStatusChanged' &&
        e.data.newStatus === 'Rejected' &&
        e.data.note === 'Auto-declined due to employee termination'
    );
    assert.ok(autoDeclinedEvt, 'expected LeaveStatusChanged Rejected event from terminate auto-decline');
  });

  it('exports employees as formula-safe CSV for Manager and HRAdmin', async () => {
    const formulaEmp = await api('POST', '/Employees', {
      auth: AUTH.hr,
      body: {
        employeeId: 'EMP-1099',
        firstName: '=CMD()',
        lastName: 'Tester',
        email: 'formula.test@example.com',
        role: 'QA, Lead',
        hireDate: '2026-08-01',
        salary: 90000,
        department_ID: ENG_ID,
      },
    });
    assert.equal(formulaEmp.status, 201);

    const res = await api('GET', '/exportEmployeesCsv()', { auth: AUTH.manager });
    assert.equal(res.status, 200);
    const csv = res.data.value;
    const lines = csv.split('\r\n');
    assert.equal(lines[0], 'employeeId,fullName,email,role,departmentCode,status,hireDate,salary,currency');
    assert.ok(lines.some((line) => line.startsWith('EMP-1001,Aarav Sharma,')));
    assert.ok(lines.some((line) => line.includes('"\'=CMD() Tester"') && line.includes('"QA, Lead"')));
  });

  it('exposes Northwind externalEmployees and HRAdmin importNorthwindEmployee workflow', async () => {
    // RBAC: Employee cannot list external directory; Manager cannot import
    const empList = await api('GET', '/externalEmployees()', { auth: AUTH.employee });
    assert.equal(empList.status, 403);

    const empImport = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.employee,
      body: { northwindId: 1, department_ID: ENG_ID, salary: 85000 },
    });
    assert.equal(empImport.status, 403);

    const mgrImport = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.manager,
      body: { northwindId: 1, department_ID: ENG_ID, salary: 85000 },
    });
    assert.equal(mgrImport.status, 403);

    // Manager can read external directory
    const listBefore = await api('GET', '/externalEmployees()', { auth: AUTH.manager });
    assert.equal(listBefore.status, 200);
    assert.ok(Array.isArray(listBefore.data.value));
    const nancy = listBefore.data.value.find((e) => e.northwindId === 1);
    assert.ok(nancy, 'expected Northwind employee 1 (Nancy Davolio)');
    assert.equal(nancy.fullName, 'Nancy Davolio');
    assert.equal(nancy.alreadyImported, false);

    // Validation errors on import
    const badSalary = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 1, department_ID: ENG_ID, salary: 0 },
    });
    assert.equal(badSalary.status, 400);

    const roundingZeroSalary = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 1, department_ID: ENG_ID, salary: 0.001 },
    });
    assert.equal(roundingZeroSalary.status, 400);

    const overflowSalary = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 1, department_ID: ENG_ID, salary: 100000000 },
    });
    assert.equal(overflowSalary.status, 400);

    const longEmail = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 1, department_ID: ENG_ID, salary: 85000, email: `${'a'.repeat(115)}@example.com` },
    });
    assert.equal(longEmail.status, 400);

    const oversizedId = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 10000000000000, department_ID: ENG_ID, salary: 85000 },
    });
    assert.equal(oversizedId.status, 400);

    const badEmail = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 1, department_ID: ENG_ID, salary: 85000, email: 'not-an-email' },
    });
    assert.equal(badEmail.status, 400);

    const badDept = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 1, department_ID: '00000000-0000-4000-8000-000000000000', salary: 85000 },
    });
    assert.equal(badDept.status, 400);

    const missingNw = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 999, department_ID: ENG_ID, salary: 85000 },
    });
    assert.equal(missingNw.status, 404);

    // Valid import (default synthetic email)
    const imported = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 1, department_ID: ENG_ID, salary: 85000 },
    });
    assert.equal(imported.status, 200);
    assert.equal(imported.data.employeeId, 'NW-1');
    assert.equal(imported.data.fullName, 'Nancy Davolio');
    assert.equal(imported.data.email, 'nancy.davolio.nw1@example.com');
    assert.equal(imported.data.role, 'Sales Representative');
    assert.equal(imported.data.hireDate, '1992-05-01');
    assert.equal(imported.data.department_ID, ENG_ID);
    assert.equal(Number(imported.data.salary), 85000);

    // Duplicate import blocked with 409
    const dup = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 1, department_ID: ENG_ID, salary: 85000 },
    });
    assert.equal(dup.status, 409);

    // Duplicate email (case-insensitive) against existing employee blocked with 409
    const dupEmail = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 2, department_ID: ENG_ID, salary: 95000, email: 'AARAV.SHARMA@example.com' },
    });
    assert.equal(dupEmail.status, 409);

    // Valid import without department (unassigned) and with custom mixed-case email
    const unassignedImport = await api('POST', '/importNorthwindEmployee', {
      auth: AUTH.hr,
      body: { northwindId: 2, salary: 95000, email: 'Andrew.Fuller@example.com' },
    });
    assert.equal(unassignedImport.status, 200);
    assert.equal(unassignedImport.data.employeeId, 'NW-2');
    assert.equal(unassignedImport.data.department_ID, null);
    assert.equal(unassignedImport.data.email, 'andrew.fuller@example.com');

    // Concurrent duplicate import: exactly one 200 and one 409
    const [r1, r2] = await Promise.all([
      api('POST', '/importNorthwindEmployee', { auth: AUTH.hr, body: { northwindId: 3, salary: 78000 } }),
      api('POST', '/importNorthwindEmployee', { auth: AUTH.hr, body: { northwindId: 3, salary: 78000 } }),
    ]);
    assert.deepEqual([r1.status, r2.status].sort((a, b) => a - b), [200, 409]);

    // Already-imported flag flips to true
    const listAfter = await api('GET', '/externalEmployees()', { auth: AUTH.hr });
    assert.equal(listAfter.status, 200);
    const nancyAfter = listAfter.data.value.find((e) => e.northwindId === 1);
    assert.equal(nancyAfter.alreadyImported, true);

    // Audit log written
    const audits = await api('GET', "/AuditLogs?$filter=action eq 'EMPLOYEE_IMPORTED'", { auth: AUTH.hr });
    assert.equal(audits.status, 200);
    assert.ok(audits.data.value.some((a) => a.details.includes('NW-1')));
  });
});
