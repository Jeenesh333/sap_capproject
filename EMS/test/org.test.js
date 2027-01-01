const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { wouldCreateCycle, buildOrgTree } = require('../srv/lib/org');

const DEPTS = [{ ID: 'd1', code: 'ENG', name: 'Engineering' }, { ID: 'd2', code: 'HR', name: 'Human Resources' }];

describe('EMS srv/lib/org', () => {
  it('detects self-management and indirect reporting cycles', () => {
    const emps = [
      { ID: 'a', manager_ID: null },
      { ID: 'b', manager_ID: 'a' },
      { ID: 'c', manager_ID: 'b' },
      { ID: 'd', manager_ID: null },
    ];
    assert.equal(wouldCreateCycle(emps, 'a', 'a'), true);
    assert.equal(wouldCreateCycle(emps, 'a', 'b'), true);
    assert.equal(wouldCreateCycle(emps, 'a', 'c'), true);
    assert.equal(wouldCreateCycle(emps, 'a', 'd'), false);
    assert.equal(wouldCreateCycle(emps, 'c', null), false);
    assert.equal(wouldCreateCycle(emps, 'd', 'c'), false);
  });

  it('handles pre-existing cycles without infinite looping', () => {
    const cyclic = [
      { ID: 'a', manager_ID: 'b' },
      { ID: 'b', manager_ID: 'a' },
    ];
    assert.equal(wouldCreateCycle(cyclic, 'c', 'a'), false);
  });

  it('builds a depth-first org list with direct and total team counts', () => {
    const emps = [
      { ID: 'a', employeeId: 'EMP-1', firstName: 'Aarav', lastName: 'Sharma', role: 'VP Eng', status: 'Active', department_ID: 'd1', manager_ID: null },
      { ID: 'b', employeeId: 'EMP-2', firstName: 'Maya', lastName: 'Patel', role: 'Lead', status: 'Active', department_ID: 'd1', manager_ID: 'a' },
      { ID: 'c', employeeId: 'EMP-3', firstName: 'Noah', lastName: 'Verma', role: 'Dev', status: 'OnLeave', department_ID: 'd1', manager_ID: 'b' },
      { ID: 't', employeeId: 'EMP-4', firstName: 'Old', lastName: 'Emp', role: 'Dev', status: 'Terminated', department_ID: 'd1', manager_ID: 'a' },
      { ID: 'h', employeeId: 'EMP-5', firstName: 'Liam', lastName: 'OConnor', role: 'HR Lead', status: 'Active', department_ID: 'd2', manager_ID: null },
    ];

    const nodes = buildOrgTree(emps, DEPTS);
    assert.equal(nodes.length, 4); // Terminated excluded
    assert.deepEqual(
      nodes.map((n) => [n.employeeId, n.depth, n.directReportCount, n.totalTeamSize]),
      [
        ['EMP-1', 0, 1, 2],
        ['EMP-2', 1, 1, 1],
        ['EMP-3', 2, 0, 0],
        ['EMP-5', 0, 0, 0],
      ]
    );
    assert.equal(nodes[1].managerName, 'Aarav Sharma');
    assert.equal(nodes[1].departmentCode, 'ENG');
  });

  it('treats employees pointing at terminated or missing managers as roots', () => {
    const emps = [
      { ID: 'm', employeeId: 'EMP-0', firstName: 'Gone', lastName: 'Mgr', role: 'Mgr', status: 'Terminated', department_ID: 'd1', manager_ID: null },
      { ID: 'e', employeeId: 'EMP-1', firstName: 'Still', lastName: 'Here', role: 'Dev', status: 'Active', department_ID: 'd1', manager_ID: 'm' },
    ];
    const nodes = buildOrgTree(emps, DEPTS);
    assert.equal(nodes.length, 1);
    assert.equal(nodes[0].depth, 0);
    assert.equal(nodes[0].managerName, null);
  });
});
