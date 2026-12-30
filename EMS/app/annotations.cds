using EmployeeService from '../srv/ems-service';

annotate EmployeeService.Departments with @(
  title : '{i18n>departmentsTitle}',
  UI    : {
    HeaderInfo : {
      TypeName       : 'Department',
      TypeNamePlural : 'Departments',
      Title          : { Value : name },
      Description    : { Value : code }
    },
    SelectionFields : [code],
    LineItem : [
      { Value : code,       Label : 'Code' },
      { Value : name,       Label : 'Department' },
      { Value : costCenter, Label : 'Cost Center' },
      { Value : budget,     Label : 'Annual Budget' }
    ]
  }
);

annotate EmployeeService.Employees with {
  status @title : 'Status';
  department @(
    title  : 'Department',
    Common : {
      Text            : department.name,
      TextArrangement : #TextOnly,
      ValueList       : {
        Label          : 'Departments',
        CollectionPath : 'Departments',
        Parameters     : [
          { $Type : 'Common.ValueListParameterInOut',       LocalDataProperty : department_ID, ValueListProperty : 'ID' },
          { $Type : 'Common.ValueListParameterDisplayOnly', ValueListProperty : 'code' },
          { $Type : 'Common.ValueListParameterDisplayOnly', ValueListProperty : 'name' }
        ]
      }
    }
  );
};

annotate EmployeeService.Employees with @(
  title : '{i18n>employeesTitle}',
  UI    : {
    HeaderInfo : {
      TypeName       : 'Employee',
      TypeNamePlural : 'Employees',
      Title          : { Value : fullName },
      Description    : { Value : role }
    },
    HeaderFacets : [
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'StatusKPI',
        Target : '@UI.DataPoint#Status'
      },
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'SalaryKPI',
        Target : '@UI.DataPoint#Salary'
      }
    ],
    DataPoint #Status : {
      Title       : 'Status',
      Value       : status,
      Criticality : statusCriticality
    },
    DataPoint #Salary : {
      Title : 'Annual Salary',
      Value : salary
    },
    SelectionFields : [department_ID, status],
    LineItem : [
      { Value : employeeId,      Label : 'Employee ID' },
      { Value : fullName,        Label : 'Name' },
      { Value : role,            Label : 'Role' },
      { Value : department_ID,   Label : 'Department' },
      { Value : status,          Label : 'Status', Criticality : statusCriticality, CriticalityRepresentation : #WithIcon },
      { Value : salary,          Label : 'Salary' },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.promote',   Label : '{i18n>actionPromote}' },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.transfer',  Label : '{i18n>actionTransfer}' },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.terminate', Label : '{i18n>actionTerminate}', Criticality : #Negative }
    ],
    Identification : [
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.promote',   Label : '{i18n>actionPromote}' },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.transfer',  Label : '{i18n>actionTransfer}' },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.terminate', Label : '{i18n>actionTerminate}', Criticality : #Negative }
    ],
    Facets : [
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'EmployeeDetails',
        Label  : 'Employee Details',
        Target : '@UI.FieldGroup#Details'
      },
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'EmployeeLeaves',
        Label  : '{i18n>leaveRequestsTitle}',
        Target : 'leaveRequests/@UI.LineItem'
      }
    ],
    FieldGroup #Details : {
      Data : [
        { Value : employeeId,    Label : 'Employee ID' },
        { Value : firstName,     Label : 'First Name' },
        { Value : lastName,      Label : 'Last Name' },
        { Value : email,         Label : 'Email' },
        { Value : role,          Label : 'Role' },
        { Value : department_ID, Label : 'Department' },
        { Value : status,        Label : 'Status', Criticality : statusCriticality },
        { Value : hireDate,      Label : 'Hire Date' },
        { Value : salary,        Label : 'Salary' }
      ]
    }
  }
);

annotate EmployeeService.LeaveRequests with {
  employee @(
    title  : 'Employee',
    Common : {
      Text            : employee.lastName,
      TextArrangement : #TextFirst,
      ValueList       : {
        Label          : 'Employees',
        CollectionPath : 'Employees',
        Parameters     : [
          { $Type : 'Common.ValueListParameterInOut',       LocalDataProperty : employee_ID, ValueListProperty : 'ID' },
          { $Type : 'Common.ValueListParameterDisplayOnly', ValueListProperty : 'employeeId' },
          { $Type : 'Common.ValueListParameterDisplayOnly', ValueListProperty : 'lastName' }
        ]
      }
    }
  );
};

annotate EmployeeService.LeaveRequests with @(
  title : '{i18n>leaveRequestsTitle}',
  UI    : {
    HeaderInfo : {
      TypeName       : 'Leave Request',
      TypeNamePlural : 'Leave Requests',
      Title          : { Value : employee.lastName },
      Description    : { Value : type }
    },
    SelectionFields : [status, type],
    LineItem : [
      { Value : employee_ID,  Label : 'Employee' },
      { Value : type,         Label : 'Type' },
      { Value : startDate,    Label : 'Start Date' },
      { Value : endDate,      Label : 'End Date' },
      { Value : days,         Label : 'Days' },
      { Value : status,       Label : 'Status', Criticality : statusCriticality, CriticalityRepresentation : #WithIcon },
      { Value : reviewerNote, Label : 'Reviewer Note' },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.approve', Label : '{i18n>actionApprove}', Criticality : #Positive },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.decline', Label : '{i18n>actionDecline}', Criticality : #Negative },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.cancel',  Label : '{i18n>actionCancel}' }
    ]
  }
);

annotate EmployeeService.AuditLogs with @(
  title : '{i18n>auditLogsTitle}',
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
  title : '{i18n>salaryHistoryTitle}',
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
