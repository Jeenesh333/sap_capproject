using { ems } from '../db/schema';

service EmployeeService @(path: '/api/ems') {
  entity Departments as projection on ems.Departments;

  entity Employees as projection on ems.Employees {
    *,
    virtual null as fullName : String(121)
  } actions {
    action promote(newRole : String(80), newSalary : Decimal(10, 2)) returns Employees;
  };

  entity LeaveRequests as projection on ems.LeaveRequests actions {
    action approve(note : String(200)) returns LeaveRequests;
    action decline(note : String(200)) returns LeaveRequests;
  };

  type DepartmentSummaryItem {
    departmentCode  : String(10);
    departmentName  : String(100);
    headcount       : Integer;
    activeCount     : Integer;
    totalSalary     : Decimal(12, 2);
    budget          : Decimal(12, 2);
    remainingBudget : Decimal(12, 2);
  }

  function departmentSummary() returns array of DepartmentSummaryItem;
}
