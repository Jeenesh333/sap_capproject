using { cuid, managed, Currency } from '@sap/cds/common';

namespace ems;

type EmployeeStatus : String(16) enum {
  Active;
  OnLeave;
  Terminated;
} default 'Active';

type LeaveType : String(16) enum {
  Annual;
  Sick;
  Unpaid;
} default 'Annual';

type LeaveStatus : String(16) enum {
  Pending;
  Approved;
  Rejected;
  Cancelled;
} default 'Pending';

type ReviewStatus : String(16) enum {
  Draft;
  Submitted;
  Completed;
} default 'Draft';

@assert.unique: { code: [code] }
entity Departments : cuid, managed {
  code       : String(10) @mandatory;
  name       : String(100) @mandatory;
  costCenter : String(20);
  budget     : Decimal(12, 2) default 0;
  currency   : Currency default 'USD';
  manager    : Association to Employees;
  employees  : Association to many Employees
                 on employees.department = $self;
}

@assert.unique: {
  employeeId: [employeeId],
  email: [email]
}
entity Employees : cuid, managed {
  employeeId    : String(16) @mandatory;
  firstName     : String(60) @mandatory;
  lastName      : String(60) @mandatory;
  email         : String(120) @mandatory;
  role          : String(80) @mandatory;
  status        : EmployeeStatus;
  hireDate      : Date @mandatory;
  salary        : Decimal(10, 2) @mandatory;
  currency      : Currency default 'USD';
  department    : Association to Departments;
  manager       : Association to Employees;
  directReports : Association to many Employees
                    on directReports.manager = $self;
  leaveRequests : Composition of many LeaveRequests
                    on leaveRequests.employee = $self;
  reviews       : Association to many PerformanceReviews
                    on reviews.employee = $self;
}

entity LeaveRequests : cuid, managed {
  employee     : Association to Employees @mandatory;
  type         : LeaveType;
  startDate    : Date @mandatory;
  endDate      : Date @mandatory;
  days         : Integer;
  reason       : String(300);
  status       : LeaveStatus;
  reviewerNote : String(200);
}

entity AuditLogs : cuid {
  createdAt  : Timestamp @cds.on.insert: $now;
  actor      : String(100) @mandatory;
  action     : String(40) @mandatory;
  entityName : String(60) @mandatory;
  entityId   : String(64) @mandatory;
  details    : String(500);
}

entity SalaryHistory : cuid {
  effectiveAt    : Timestamp @cds.on.insert: $now;
  employee       : Association to Employees @mandatory;
  previousRole   : String(80) @mandatory;
  newRole        : String(80) @mandatory;
  previousSalary : Decimal(10, 2) @mandatory;
  newSalary      : Decimal(10, 2) @mandatory;
  changePct      : Decimal(6, 2) @mandatory;
  changedBy      : String(100) @mandatory;
}

entity PerformanceReviews : cuid, managed {
  employee : Association to Employees @mandatory;
  reviewer : Association to Employees @mandatory;
  period   : String(16) @mandatory;
  rating   : Integer;
  summary  : String(1000);
  goals    : String(1000);
  status   : ReviewStatus;
}
