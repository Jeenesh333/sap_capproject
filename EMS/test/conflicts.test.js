const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { findLeaveConflicts } = require('../srv/lib/conflicts');

const DEPTS = [
  { ID: 'd-eng', code: 'ENG', name: 'Engineering' },
  { ID: 'd-hr', code: 'HR', name: 'People Operations' },
];

const EMPS = [
  { ID: 'e1', employeeId: 'EMP-1', firstName: 'Aarav', lastName: 'Sharma', status: 'Active', department_ID: 'd-eng' },
  { ID: 'e2', employeeId: 'EMP-2', firstName: 'Maya', lastName: 'Patel', status: 'Active', department_ID: 'd-eng' },
  { ID: 'e3', employeeId: 'EMP-3', firstName: 'Noah', lastName: 'Verma', status: 'OnLeave', department_ID: 'd-eng' },
  { ID: 'e4', employeeId: 'EMP-4', firstName: 'Old', lastName: 'Emp', status: 'Terminated', department_ID: 'd-eng' },
  { ID: 'e5', employeeId: 'EMP-5', firstName: 'Liam', lastName: 'OConnor', status: 'Active', department_ID: 'd-hr' },
];

describe('EMS srv/lib/conflicts', () => {
  it('merges contiguous overlapping leave days into a single High/Medium conflict interval', () => {
    const leaves = [
      { employee_ID: 'e1', status: 'Approved', startDate: '2026-12-28', endDate: '2026-12-30' },
      { employee_ID: 'e2', status: 'Pending', startDate: '2026-12-29', endDate: '2026-12-31' },
    ];
    const result = findLeaveConflicts(leaves, EMPS, DEPTS, '2026-12-28', '2027-01-10');
    assert.equal(result.length, 1);
    assert.deepEqual(result[0], {
      departmentCode: 'ENG',
      departmentName: 'Engineering',
      startDate: '2026-12-29',
      endDate: '2026-12-30',
      overlapDays: 2,
      employeeCount: 2,
      employees: ['EMP-1 (Aarav Sharma)', 'EMP-2 (Maya Patel)'],
      statuses: ['Approved', 'Pending'],
      severity: 'High', // 2 of 3 non-terminated ENG members (66.7% >= 50%)
    });
  });

  it('ignores same-employee duplicate leaves, terminated employees, and Cancelled/Rejected leaves', () => {
    const leaves = [
      { employee_ID: 'e1', status: 'Approved', startDate: '2026-12-28', endDate: '2026-12-30' },
      { employee_ID: 'e1', status: 'Pending', startDate: '2026-12-29', endDate: '2026-12-30' },
      { employee_ID: 'e4', status: 'Approved', startDate: '2026-12-28', endDate: '2026-12-30' },
      { employee_ID: 'e2', status: 'Cancelled', startDate: '2026-12-28', endDate: '2026-12-30' },
      { employee_ID: 'e3', status: 'Rejected', startDate: '2026-12-28', endDate: '2026-12-30' },
      { employee_ID: 'e5', status: 'Approved', startDate: '2026-12-28', endDate: '2026-12-30' }, // different dept
    ];
    assert.deepEqual(findLeaveConflicts(leaves, EMPS, DEPTS, '2026-12-28', '2027-01-10'), []);
  });

  it('assigns Medium severity when under 3 employees and under 50% of department headcount', () => {
    const bigEng = [
      ...EMPS,
      { ID: 'e6', employeeId: 'EMP-6', firstName: 'A', lastName: 'B', status: 'Active', department_ID: 'd-eng' },
      { ID: 'e7', employeeId: 'EMP-7', firstName: 'C', lastName: 'D', status: 'Active', department_ID: 'd-eng' },
    ]; // 5 non-terminated in ENG -> 2/5 = 40% < 50%
    const leaves = [
      { employee_ID: 'e1', status: 'Approved', startDate: '2027-01-05', endDate: '2027-01-05' },
      { employee_ID: 'e2', status: 'Approved', startDate: '2027-01-05', endDate: '2027-01-05' },
    ];
    const result = findLeaveConflicts(leaves, bigEng, DEPTS, '2027-01-01', '2027-01-31');
    assert.equal(result.length, 1);
    assert.equal(result[0].severity, 'Medium');
    assert.equal(result[0].overlapDays, 1);
  });

  it('splits conflict windows when the set of overlapping employees changes', () => {
    const leaves = [
      { employee_ID: 'e1', status: 'Approved', startDate: '2027-01-05', endDate: '2027-01-07' },
      { employee_ID: 'e2', status: 'Approved', startDate: '2027-01-05', endDate: '2027-01-06' },
      { employee_ID: 'e3', status: 'Pending', startDate: '2027-01-06', endDate: '2027-01-07' },
    ];
    const result = findLeaveConflicts(leaves, EMPS, DEPTS, '2027-01-01', '2027-01-31');
    assert.equal(result.length, 3);
    assert.deepEqual(
      result.map((r) => [r.startDate, r.endDate, r.employeeCount]),
      [
        ['2027-01-05', '2027-01-05', 2],
        ['2027-01-06', '2027-01-06', 3],
        ['2027-01-07', '2027-01-07', 2],
      ]
    );
  });
});
