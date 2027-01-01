const { DAY_MS, parseIsoDate, formatUtcDate, fullNameOf } = require('./utils');

function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

/**
 * Find contiguous date windows where 2+ distinct non-terminated employees
 * in the same department have overlapping Pending or Approved leaves within
 * [todayStr, cutoffStr].
 */
function findLeaveConflicts(leaves, employees, departments, todayStr, cutoffStr) {
  const empById = new Map();
  const deptHeadcount = new Map();

  for (const emp of employees) {
    if (emp.status === 'Terminated') continue;
    empById.set(emp.ID, emp);
    if (emp.department_ID) {
      deptHeadcount.set(emp.department_ID, (deptHeadcount.get(emp.department_ID) || 0) + 1);
    }
  }

  const deptById = new Map(departments.map((d) => [d.ID, d]));
  const activeByDept = new Map();

  for (const leave of leaves) {
    if (leave.status !== 'Pending' && leave.status !== 'Approved') continue;
    if (leave.endDate < todayStr || leave.startDate > cutoffStr) continue;

    const emp = empById.get(leave.employee_ID);
    if (!emp || !emp.department_ID || !deptById.has(emp.department_ID)) continue;

    const clampedStart = leave.startDate < todayStr ? todayStr : leave.startDate;
    const clampedEnd = leave.endDate > cutoffStr ? cutoffStr : leave.endDate;
    if (clampedEnd < clampedStart) continue;

    if (!activeByDept.has(emp.department_ID)) activeByDept.set(emp.department_ID, []);
    activeByDept.get(emp.department_ID).push({ emp, status: leave.status, start: clampedStart, end: clampedEnd });
  }

  const conflicts = [];

  for (const [deptId, entries] of activeByDept.entries()) {
    const dept = deptById.get(deptId);
    const totalMembers = deptHeadcount.get(deptId) || 0;

    // Collect day-by-day active employee -> statuses map for this department
    const dayMap = new Map();
    for (const entry of entries) {
      let cur = parseIsoDate(entry.start);
      const end = parseIsoDate(entry.end);
      if (!cur || !end) continue;
      while (cur <= end) {
        const key = formatUtcDate(cur);
        if (!dayMap.has(key)) dayMap.set(key, new Map());
        const empStatuses = dayMap.get(key);
        if (!empStatuses.has(entry.emp.ID)) empStatuses.set(entry.emp.ID, new Set());
        empStatuses.get(entry.emp.ID).add(entry.status);
        cur = addDays(cur, 1);
      }
    }

    const sortedDays = [...dayMap.keys()].sort();
    let current = null;

    for (const day of sortedDays) {
      const empStatuses = dayMap.get(day);
      if (empStatuses.size < 2) {
        if (current) {
          conflicts.push(current);
          current = null;
        }
        continue;
      }

      const empIds = [...empStatuses.keys()].sort((a, b) => {
        const ea = empById.get(a).employeeId || '';
        const eb = empById.get(b).employeeId || '';
        return ea.localeCompare(eb);
      });
      const statuses = [...new Set([...empStatuses.values()].flatMap((s) => [...s]))].sort();
      const sig = `${empIds.join('|')}#${statuses.join('|')}`;

      if (current && current._sig === sig) {
        const prevDate = parseIsoDate(current.endDate);
        if (prevDate && formatUtcDate(addDays(prevDate, 1)) === day) {
          current.endDate = day;
          current.overlapDays += 1;
          continue;
        }
      }

      if (current) conflicts.push(current);

      const employeeCount = empIds.length;
      const severity = employeeCount >= 3 || (totalMembers > 0 && employeeCount / totalMembers >= 0.5)
        ? 'High'
        : 'Medium';

      current = {
        _sig: sig,
        departmentCode: dept.code,
        departmentName: dept.name,
        startDate: day,
        endDate: day,
        overlapDays: 1,
        employeeCount,
        employees: empIds.map((id) => {
          const e = empById.get(id);
          return `${e.employeeId} (${fullNameOf(e)})`;
        }),
        statuses,
        severity,
      };
    }

    if (current) conflicts.push(current);
  }

  return conflicts
    .map(({ _sig, ...rest }) => rest)
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.departmentCode.localeCompare(b.departmentCode));
}

module.exports = { findLeaveConflicts };
