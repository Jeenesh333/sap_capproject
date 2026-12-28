using EmployeeService from '../srv/ems-service';

annotate EmployeeService.Departments with @(
  title : 'Departments',
  UI    : {
    HeaderInfo : {
      TypeName       : 'Department',
      TypeNamePlural : 'Departments',
      Title          : { Value : name },
      Description    : { Value : code }
    },
    LineItem : [
      { Value : code,       Label : 'Code' },
      { Value : name,       Label : 'Department' },
      { Value : costCenter, Label : 'Cost Center' },
      { Value : budget,     Label : 'Annual Budget' }
    ]
  }
);

annotate EmployeeService.Employees with @(
  title : 'Employees',
  UI    : {
    HeaderInfo : {
      TypeName       : 'Employee',
      TypeNamePlural : 'Employees',
      Title          : { Value : fullName },
      Description    : { Value : role }
    },
    SelectionFields : [department_ID, status],
    LineItem : [
      { Value : employeeId,      Label : 'Employee ID' },
      { Value : fullName,        Label : 'Name' },
      { Value : email,           Label : 'Email' },
      { Value : role,            Label : 'Role' },
      { Value : department.name, Label : 'Department' },
      { Value : status,          Label : 'Status' },
      { Value : salary,          Label : 'Salary' }
    ],
    Facets : [
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'EmployeeDetails',
        Label  : 'Employee Details',
        Target : '@UI.FieldGroup#Details'
      }
    ],
    FieldGroup #Details : {
      Data : [
        { Value : employeeId, Label : 'Employee ID' },
        { Value : firstName,  Label : 'First Name' },
        { Value : lastName,   Label : 'Last Name' },
        { Value : email,      Label : 'Email' },
        { Value : role,       Label : 'Role' },
        { Value : status,     Label : 'Status' },
        { Value : hireDate,   Label : 'Hire Date' },
        { Value : salary,     Label : 'Salary' }
      ]
    }
  }
);

annotate EmployeeService.LeaveRequests with @(
  title : 'Leave Requests',
  UI    : {
    HeaderInfo : {
      TypeName       : 'Leave Request',
      TypeNamePlural : 'Leave Requests',
      Title          : { Value : employee.lastName },
      Description    : { Value : type }
    },
    SelectionFields : [status, type],
    LineItem : [
      { Value : employee.employeeId, Label : 'Employee ID' },
      { Value : employee.lastName,   Label : 'Last Name' },
      { Value : type,                Label : 'Type' },
      { Value : startDate,           Label : 'Start Date' },
      { Value : endDate,             Label : 'End Date' },
      { Value : days,                Label : 'Days' },
      { Value : status,              Label : 'Status' },
      { Value : reviewerNote,        Label : 'Reviewer Note' }
    ]
  }
);

annotate EmployeeService.AuditLogs with @(
  title : 'Audit Logs',
  UI    : {
    HeaderInfo : {
      TypeName       : 'Audit Log',
      TypeNamePlural : 'Audit Logs',
      Title          : { Value : action },
      Description    : { Value : entityName }
    },
    SelectionFields : [action, entityName],
    LineItem : [
      { Value : createdAt,  Label : 'Timestamp' },
      { Value : actor,      Label : 'Actor' },
      { Value : action,     Label : 'Action' },
      { Value : entityName, Label : 'Entity' },
      { Value : entityId,   Label : 'Entity ID' },
      { Value : details,    Label : 'Details' }
    ]
  }
);

annotate EmployeeService.SalaryHistory with @(
  title : 'Salary History',
  UI    : {
    HeaderInfo : {
      TypeName       : 'Salary Change',
      TypeNamePlural : 'Salary History',
      Title          : { Value : newRole },
      Description    : { Value : employee.employeeId }
    },
    SelectionFields : [employee_ID, changedBy],
    LineItem : [
      { Value : effectiveAt,         Label : 'Effective At' },
      { Value : employee.employeeId, Label : 'Employee ID' },
      { Value : previousRole,        Label : 'Previous Role' },
      { Value : newRole,             Label : 'New Role' },
      { Value : previousSalary,      Label : 'Previous Salary' },
      { Value : newSalary,           Label : 'New Salary' },
      { Value : changePct,           Label : 'Change %' },
      { Value : changedBy,           Label : 'Changed By' }
    ]
  }
);
