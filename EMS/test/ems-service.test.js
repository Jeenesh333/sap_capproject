const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const cds = require('@sap/cds');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const ENG_ID = '11111111-1111-4111-8111-111111111101';
const MAYA_ID = '22222222-2222-4222-8222-222222222202';
const LIAM_ID = '22222222-2222-4222-8222-222222222203';
const PENDING_LEAVE_ID = '33333333-3333-4333-8333-333333333301';

const AUTH = {
  hr: `Basic ${Buffer.from('hr:hr').toString('base64')}`,
  manager: `Basic ${Buffer.from('manager:manager').toString('base64')}`,
  employee: `Basic ${Buffer.from('employee:employee').toString('base64')}`,
};

let server;
let baseUrl;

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
    process.chdir(PROJECT_ROOT);
    cds.root = PROJECT_ROOT;
    cds.env.server.shutdown_on_uncaught_errors = false;
    cds.env.requires.db = { kind: 'sqlite', credentials: { url: ':memory:' } };
    const db = await cds.deploy('*').to('db', { silent: true });
    cds.db = db;
    server = await cds.server({ port: 0, root: PROJECT_ROOT });
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}/api/ems`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (cds.db?.disconnect) {
      await cds.db.disconnect();
    }
  });

  it('rejects unauthenticated requests with 401', async () => {
    const { status } = await api('GET', '/Employees');
    assert.equal(status, 401);
  });

  it('lists seeded employees with virtual fullName for authenticated users', async () => {
    const { status, data } = await api('GET', '/Employees?$orderby=employeeId', { auth: AUTH.employee });
    assert.equal(status, 200);
    assert.equal(data.value.length, 5);
    assert.equal(data.value[0].fullName, 'Aarav Sharma');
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

    const mgrPromote = await api('POST', `/Employees(${MAYA_ID})/EmployeeService.promote`, {
      auth: AUTH.manager,
      body: { newRole: 'Staff Engineer', newSalary: 130000 },
    });
    assert.equal(mgrPromote.status, 403);

    const mgrAudit = await api('GET', '/AuditLogs', { auth: AUTH.manager });
    assert.equal(mgrAudit.status, 403);
  });

  it('creates a valid employee as HRAdmin and rejects invalid email or salary', async () => {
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
  });

  it('promotes an employee as HRAdmin and rejects pay cuts', async () => {
    const payCut = await api('POST', `/Employees(${MAYA_ID})/EmployeeService.promote`, {
      auth: AUTH.hr,
      body: { newRole: 'Staff Engineer', newSalary: 90000 },
    });
    assert.equal(payCut.status, 400);

    const promoted = await api('POST', `/Employees(${MAYA_ID})/EmployeeService.promote`, {
      auth: AUTH.hr,
      body: { newRole: 'Staff Backend Engineer', newSalary: 130000 },
    });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.data.role, 'Staff Backend Engineer');
    assert.equal(Number(promoted.data.salary), 130000);
  });

  it('returns department headcount and budget summary for Manager', async () => {
    const { status, data } = await api('GET', '/departmentSummary()', { auth: AUTH.manager });
    assert.equal(status, 200);
    const eng = data.value.find((d) => d.departmentCode === 'ENG');
    assert.ok(eng);
    assert.equal(eng.headcount, 4); // 3 seeded + Priya Nair
    assert.equal(eng.activeCount, 3); // Noah is OnLeave
    assert.equal(Number(eng.totalSalary), 440000); // 135k + 130k (promoted) + 95k + 80k
    assert.equal(Number(eng.remainingBudget), 10000);
  });

  it('records audit log entries visible to HRAdmin', async () => {
    const { status, data } = await api('GET', '/AuditLogs', { auth: AUTH.hr });
    assert.equal(status, 200);

    const byAction = new Map(data.value.map((entry) => [entry.action, entry]));
    assert.equal(byAction.get('EMPLOYEE_CREATED')?.actor, 'hr');
    assert.equal(byAction.get('LEAVE_APPROVED')?.actor, 'manager');
    assert.equal(byAction.get('EMPLOYEE_PROMOTED')?.actor, 'hr');
  });
});
