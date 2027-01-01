const { fullNameOf } = require('./utils');

function wouldCreateCycle(employees, employeeId, proposedManagerId) {
  if (!proposedManagerId) return false;
  if (proposedManagerId === employeeId) return true;

  const managerById = new Map(employees.map((e) => [e.ID, e.manager_ID || null]));
  const visited = new Set([employeeId]);
  let cursor = proposedManagerId;

  while (cursor) {
    if (visited.has(cursor)) {
      return cursor === employeeId;
    }
    visited.add(cursor);
    cursor = managerById.get(cursor) || null;
  }
  return false;
}

function buildOrgTree(employees, departments) {
  const active = employees.filter((e) => e.status !== 'Terminated');
  const activeById = new Map(active.map((e) => [e.ID, e]));
  const deptById = new Map(departments.map((d) => [d.ID, d]));
  const childrenByMgr = new Map();

  for (const emp of active) {
    const parentId = emp.manager_ID && activeById.has(emp.manager_ID) ? emp.manager_ID : null;
    if (!childrenByMgr.has(parentId)) childrenByMgr.set(parentId, []);
    childrenByMgr.get(parentId).push(emp);
  }

  for (const list of childrenByMgr.values()) {
    list.sort((a, b) => String(a.employeeId || '').localeCompare(String(b.employeeId || '')));
  }

  const result = [];
  const visited = new Set();

  function walk(emp, depth) {
    if (visited.has(emp.ID)) return 0;
    visited.add(emp.ID);

    const children = (childrenByMgr.get(emp.ID) || []).filter((c) => !visited.has(c.ID));
    const manager = emp.manager_ID && activeById.has(emp.manager_ID) ? activeById.get(emp.manager_ID) : null;
    const dept = emp.department_ID ? deptById.get(emp.department_ID) : null;

    const node = {
      id: emp.ID,
      employeeId: emp.employeeId,
      fullName: fullNameOf(emp),
      role: emp.role,
      departmentCode: dept?.code || null,
      departmentName: dept?.name || null,
      status: emp.status,
      managerId: manager?.ID || null,
      managerName: manager ? fullNameOf(manager) : null,
      depth,
      directReportCount: children.length,
      totalTeamSize: 0,
    };
    result.push(node);

    let descendants = 0;
    for (const child of children) {
      descendants += 1 + walk(child, depth + 1);
    }
    node.totalTeamSize = descendants;
    return descendants;
  }

  for (const root of childrenByMgr.get(null) || []) {
    walk(root, 0);
  }
  // Safety net: emit any nodes trapped in a pre-existing DB cycle as roots
  for (const emp of active) {
    if (!visited.has(emp.ID)) walk(emp, 0);
  }

  return result;
}

module.exports = {
  wouldCreateCycle,
  buildOrgTree,
};
