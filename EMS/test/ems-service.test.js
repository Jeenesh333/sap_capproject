const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const cds = require('@sap/cds');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const ENG_ID = '11111111-1111-4111-8111-111111111101';
const MAYA_ID = '22222222-2222-4222-8222-222222222202';
const LIAM_ID = '22222222-2222-4222-8222-222222222203';
const PENDING_LEAVE_ID = '33333333-3333-4333-8333-333333333301';

let server;
let baseUrl;

async function api(method, urlPath, body) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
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

  it('lists seeded employees with virtual fullName', async () => {
    const { status, data } = await api('GET', '/Employees?$orderby=employeeId');
    assert.equal(status, 200);
    assert.equal(data.value.length, 5);
    assert.equal(data.value[0].fullName, 'Aarav Sharma');
  });

  it('creates a valid employee and rejects invalid email or salary', async () => {
    const badEmail = await api('POST', '/Employees', {
      employeeId: 'EMP-9001',
      firstName: 'Test',
      lastName: 'User',
      email: 'not-an-email',
      role: 'Engineer',
      hireDate: '2026-01-10',
      salary: 70000,
      department_ID: ENG_ID,
    });
    assert.equal(badEmail.status, 400);

    const badSalary = await api('POST', '/Employees', {
      employeeId: 'EMP-9002',
      firstName: 'Test',
      lastName: 'User',
      email: 'bad.salary@example.com',
      role: 'Engineer',
      hireDate: '2026-01-10',
      salary: -10,
      department_ID: ENG_ID,
    });
    assert.equal(badSalary.status, 400);

    const ok = await api('POST', '/Employees', {
      employeeId: 'EMP-1006',
      firstName: 'Priya',
      lastName: 'Nair',
      email: 'priya.nair@example.com',
      role: 'QA Engineer',
      hireDate: '2026-05-01',
      salary: 80000,
      department_ID: ENG_ID,
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.status, 'Active');
    assert.equal(ok.data.fullName, 'Priya Nair');
  });

  it('computes leave days and rejects invalid ranges and overlaps', async () => {
    const badRange = await api('POST', '/LeaveRequests', {
      employee_ID: LIAM_ID,
      type: 'Annual',
      startDate: '2026-12-10',
      endDate: '2026-12-08',
      reason: 'Invalid range',
    });
    assert.equal(badRange.status, 400);

    const overlap = await api('POST', '/LeaveRequests', {
      employee_ID: MAYA_ID,
      type: 'Annual',
      startDate: '2026-12-29',
      endDate: '2026-12-31',
      reason: 'Overlaps seeded request',
    });
    assert.equal(overlap.status, 409);

    const created = await api('POST', '/LeaveRequests', {
      employee_ID: LIAM_ID,
      type: 'Annual',
      startDate: '2027-01-04',
      endDate: '2027-01-06',
      reason: 'Short break',
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.days, 3);
    assert.equal(created.data.status, 'Pending');

    const patchStatus = await api('PATCH', `/LeaveRequests(${created.data.ID})`, {
      status: 'Approved',
    });
    assert.equal(patchStatus.status, 400);
  });

  it('approves a pending leave request and blocks repeated transitions', async () => {
    const approved = await api('POST', `/LeaveRequests(${PENDING_LEAVE_ID})/EmployeeService.approve`, {
      note: 'Enjoy your trip',
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.data.status, 'Approved');
    assert.equal(approved.data.reviewerNote, 'Enjoy your trip');

    const repeat = await api('POST', `/LeaveRequests(${PENDING_LEAVE_ID})/EmployeeService.decline`, {
      note: 'Too late',
    });
    assert.equal(repeat.status, 409);
  });

  it('promotes an employee and rejects pay cuts', async () => {
    const payCut = await api('POST', `/Employees(${MAYA_ID})/EmployeeService.promote`, {
      newRole: 'Staff Engineer',
      newSalary: 90000,
    });
    assert.equal(payCut.status, 400);

    const promoted = await api('POST', `/Employees(${MAYA_ID})/EmployeeService.promote`, {
      newRole: 'Staff Backend Engineer',
      newSalary: 130000,
    });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.data.role, 'Staff Backend Engineer');
    assert.equal(Number(promoted.data.salary), 130000);
  });

  it('returns department headcount and budget summary', async () => {
    const { status, data } = await api('GET', '/departmentSummary()');
    assert.equal(status, 200);
    const eng = data.value.find((d) => d.departmentCode === 'ENG');
    assert.ok(eng);
    assert.equal(eng.headcount, 4); // 3 seeded + Priya Nair
    assert.equal(eng.activeCount, 3); // Noah is OnLeave
    assert.equal(Number(eng.totalSalary), 440000); // 135k + 130k (promoted) + 95k + 80k
    assert.equal(Number(eng.remainingBudget), 10000);
  });
});
