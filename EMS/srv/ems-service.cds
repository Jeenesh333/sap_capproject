using { ems } from '../db/schema';

@requires: 'authenticated-user'
service EmployeeService @(path: '/api/ems') {
  @restrict: [
    { grant: 'READ', to: 'authenticated-user' },
    { grant: '*',    to: 'HRAdmin' }
  ]
  entity Departments as projection on ems.Departments;

  @restrict: [
    { grant: 'READ', to: 'authenticated-user' },
    { grant: '*',    to: 'HRAdmin' }
  ]
  entity Employees as projection on ems.Employees {
    *,
    virtual null as fullName : String(121)
  } actions {
    @requires: 'HRAdmin'
    action promote(newRole : String(80), newSalary : Decimal(10, 2)) returns Employees;
  };

  @restrict: [
    { grant: ['READ', 'CREATE', 'UPDATE'], to: 'authenticated-user' },
    { grant: 'DELETE',                     to: 'HRAdmin' },
    { grant: ['approve', 'decline'],       to: ['Manager', 'HRAdmin'] }
  ]
  entity LeaveRequests as projection on ems.LeaveRequests actions {
    @requires: ['Manager', 'HRAdmin']
    action approve(note : String(200)) returns LeaveRequests;
    @requires: ['Manager', 'HRAdmin']
    action decline(note : String(200)) returns LeaveRequests;
  };

  @readonly
  @requires: 'HRAdmin'
  entity AuditLogs as projection on ems.AuditLogs;

  type DepartmentSummaryItem {
    departmentCode  : String(10);
    departmentName  : String(100);
    headcount       : Integer;
    activeCount     : Integer;
    totalSalary     : Decimal(12, 2);
    budget          : Decimal(12, 2);
    remainingBudget : Decimal(12, 2);
  }

  @requires: ['Manager', 'HRAdmin']
  function departmentSummary() returns array of DepartmentSummaryItem;
}
