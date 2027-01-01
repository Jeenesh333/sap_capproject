using { ems } from '../db/schema';

@title: 'Employee Management System API'
@Core.Description: 'OData V4 API for departments, employees, leave workflows, RBAC, audit logging, and HR analytics.'
@Core.LongDescription: 'Reference SAP CAP v9 service providing department and employee lifecycle management (create, promote, transfer, terminate), leave request approvals with overlap checks, transactional audit logs, payroll summaries, leave balance queries, and upcoming leave forecasts.'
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
    firstName || ' ' || lastName as fullName : String(121),
    case status
      when 'Active'     then 3
      when 'OnLeave'    then 2
      when 'Terminated' then 1
      else 0
    end as statusCriticality : Integer,
    case when status in ('Active', 'OnLeave') then true else false end as isActiveForAction : Boolean
  } actions {
    @requires: 'HRAdmin'
    @Core.OperationAvailable: in.isActiveForAction
    action promote(newRole : String(80), newSalary : Decimal(10, 2)) returns Employees;
    @requires: 'HRAdmin'
    @Core.OperationAvailable: in.isActiveForAction
    action transfer(newDepartment : UUID, reason : String(200)) returns Employees;
    @requires: 'HRAdmin'
    @Core.OperationAvailable: in.isActiveForAction
    action terminate(reason : String(200)) returns Employees;
  };

  @restrict: [
    { grant: ['READ', 'CREATE', 'UPDATE', 'cancel'], to: 'authenticated-user' },
    { grant: 'DELETE',                               to: 'HRAdmin' },
    { grant: ['approve', 'decline'],                 to: ['Manager', 'HRAdmin'] }
  ]
  entity LeaveRequests as projection on ems.LeaveRequests {
    *,
    case status
      when 'Approved'  then 3
      when 'Pending'   then 2
      when 'Rejected'  then 1
      else 0
    end as statusCriticality : Integer,
    case when status = 'Pending' then true else false end as isPendingAction : Boolean
  } actions {
    @requires: ['Manager', 'HRAdmin']
    @Core.OperationAvailable: in.isPendingAction
    action approve(note : String(200)) returns LeaveRequests;
    @requires: ['Manager', 'HRAdmin']
    @Core.OperationAvailable: in.isPendingAction
    action decline(note : String(200)) returns LeaveRequests;
    @requires: 'authenticated-user'
    @Core.OperationAvailable: in.isPendingAction
    action cancel(reason : String(200)) returns LeaveRequests;
  };

  @readonly
  @requires: 'HRAdmin'
  entity AuditLogs as projection on ems.AuditLogs;

  @readonly
  @requires: 'HRAdmin'
  entity SalaryHistory as projection on ems.SalaryHistory;

  @odata.draft.enabled
  @restrict: [
    { grant: 'READ',                                     to: 'authenticated-user' },
    { grant: ['CREATE', 'UPDATE', 'DELETE', 'submit'],   to: ['Manager', 'HRAdmin'] },
    { grant: 'complete',                                 to: 'HRAdmin' }
  ]
  entity PerformanceReviews as projection on ems.PerformanceReviews {
    *,
    case status
      when 'Completed' then 3
      when 'Submitted' then 2
      else 0
    end as statusCriticality : Integer,
    case when status = 'Draft' then true else false end as isDraftAction : Boolean,
    case when status = 'Submitted' then true else false end as isSubmittedAction : Boolean
  } actions {
    @requires: ['Manager', 'HRAdmin']
    @Core.OperationAvailable: in.isDraftAction
    action submit() returns PerformanceReviews;
    @requires: 'HRAdmin'
    @Core.OperationAvailable: in.isSubmittedAction
    action complete() returns PerformanceReviews;
  };

  type DepartmentSummaryItem {
    departmentCode       : String(10);
    departmentName       : String(100);
    headcount            : Integer;
    activeCount          : Integer;
    totalSalary          : Decimal(12, 2);
    averageSalary        : Decimal(12, 2);
    budget               : Decimal(12, 2);
    remainingBudget      : Decimal(12, 2);
    budgetUtilizationPct : Decimal(6, 2);
  }

  type LeaveBalance {
    employeeId       : String(16);
    fullName         : String(121);
    year             : Integer;
    annualAllowance  : Integer;
    usedApprovedDays : Integer;
    pendingDays      : Integer;
    remainingDays    : Integer;
  }

  type UpcomingLeaveItem {
    leaveId        : UUID;
    employeeId     : String(16);
    fullName       : String(121);
    departmentCode : String(10);
    type           : String(16);
    startDate      : Date;
    endDate        : Date;
    days           : Integer;
  }

  @requires: ['Manager', 'HRAdmin']
  function departmentSummary() returns array of DepartmentSummaryItem;

  @requires: 'authenticated-user'
  function employeeLeaveBalance(employeeId : String(16), year : Integer) returns LeaveBalance;

  @requires: ['Manager', 'HRAdmin']
  function upcomingLeaves(daysAhead : Integer) returns array of UpcomingLeaveItem;

  type LeaveConflictItem {
    departmentCode : String(10);
    departmentName : String(100);
    startDate      : Date;
    endDate        : Date;
    overlapDays    : Integer;
    employeeCount  : Integer;
    employees      : array of String(140);
    statuses       : array of String(16);
    severity       : String(10);
  }

  @requires: ['Manager', 'HRAdmin']
  function leaveConflictsSummary(daysAhead : Integer) returns array of LeaveConflictItem;

  @requires: ['Manager', 'HRAdmin']
  function exportEmployeesCsv() returns LargeString;

  type ExternalEmployee {
    northwindId     : Integer;
    firstName       : String(60);
    lastName        : String(60);
    fullName        : String(121);
    title           : String(80);
    hireDate        : Date;
    city            : String(60);
    country         : String(60);
    alreadyImported : Boolean;
  }

  @requires: ['Manager', 'HRAdmin']
  function externalEmployees() returns array of ExternalEmployee;

  @requires: 'HRAdmin'
  action importNorthwindEmployee(
    northwindId   : Integer,
    department_ID : UUID,
    salary        : Decimal(10, 2),
    email         : String(120)
  ) returns Employees;

  type ExternalCustomer {
    customerId   : String(16);
    companyName  : String(120);
    contactName  : String(80);
    contactTitle : String(80);
    city         : String(60);
    country      : String(60);
    phone        : String(40);
  }

  type ExternalCustomersPage {
    source     : String(16);
    totalCount : Integer;
    items      : array of ExternalCustomer;
  }

  type NorthwindSyncResult {
    source        : String(16);
    totalRemote   : Integer;
    importedCount : Integer;
    skippedCount  : Integer;
  }

  @requires: ['Manager', 'HRAdmin']
  function externalCustomers(top : Integer, skip : Integer, search : String(80)) returns ExternalCustomersPage;

  @requires: 'HRAdmin'
  action syncNorthwindEmployees(
    defaultDepartment_ID : UUID,
    defaultSalary        : Decimal(10, 2)
  ) returns NorthwindSyncResult;

  type OrgNode {
    id                : UUID;
    employeeId        : String(16);
    fullName          : String(121);
    role              : String(80);
    departmentCode    : String(10);
    departmentName    : String(100);
    status            : String(16);
    managerId         : UUID;
    managerName       : String(121);
    depth             : Integer;
    directReportCount : Integer;
    totalTeamSize     : Integer;
  }

  @requires: 'authenticated-user'
  function orgChart() returns array of OrgNode;

  type BulkImportError {
    row        : Integer;
    employeeId : String(40);
    message    : String(200);
  }

  type BulkImportResult {
    totalRows     : Integer;
    importedCount : Integer;
    skippedCount  : Integer;
    errors        : array of BulkImportError;
  }

  @requires: 'HRAdmin'
  action importEmployeesCsv(csv : LargeString) returns BulkImportResult;

  // Domain events (ready for SAP Event Mesh binding in production)
  event EmployeePromoted {
    employeeId     : String(16);
    previousRole   : String(80);
    newRole        : String(80);
    previousSalary : Decimal(10, 2);
    newSalary      : Decimal(10, 2);
    changePct      : Decimal(6, 2);
    changedBy      : String(100);
  }

  event LeaveStatusChanged {
    leaveId        : UUID;
    employeeId     : String(16);
    previousStatus : String(16);
    newStatus      : String(16);
    actor          : String(100);
    note           : String(200);
  }

  event ReviewCompleted {
    reviewId   : UUID;
    employeeId : String(16);
    period     : String(16);
    rating     : Integer;
    actor      : String(100);
  }
}

annotate EmployeeService.Departments with {
  modifiedAt @odata.etag;
};

annotate EmployeeService.Employees with {
  modifiedAt @odata.etag;
};

annotate EmployeeService.LeaveRequests with {
  modifiedAt @odata.etag;
};
