using EmployeeService from '../srv/ems-service';

annotate EmployeeService.Departments with {
  code       @title : '{i18n>labelCode}';
  name       @title : '{i18n>labelDepartment}';
  costCenter @title : '{i18n>labelCostCenter}';
  budget     @title : '{i18n>labelAnnualBudget}' @Measures.ISOCurrency : currency_code;
};

annotate EmployeeService.Departments with @(
  title : '{i18n>departmentsTitle}',
  UI    : {
    HeaderInfo : {
      TypeName       : '{i18n>departmentType}',
      TypeNamePlural : '{i18n>departmentsTitle}',
      Title          : { Value : name },
      Description    : { Value : code }
    },
    SelectionFields : [code],
    LineItem : [
      { Value : code,       Label : '{i18n>labelCode}' },
      { Value : name,       Label : '{i18n>labelDepartment}' },
      { Value : costCenter, Label : '{i18n>labelCostCenter}' },
      { Value : budget,     Label : '{i18n>labelAnnualBudget}' }
    ],
    Facets : [
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'DepartmentDetails',
        Label  : '{i18n>labelDepartmentDetails}',
        Target : '@UI.FieldGroup#DeptDetails'
      },
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'DepartmentEmployees',
        Label  : '{i18n>employeesTitle}',
        Target : 'employees/@UI.LineItem'
      }
    ],
    FieldGroup #DeptDetails : {
      Data : [
        { Value : code,       Label : '{i18n>labelCode}' },
        { Value : name,       Label : '{i18n>labelDepartment}' },
        { Value : costCenter, Label : '{i18n>labelCostCenter}' },
        { Value : budget,     Label : '{i18n>labelAnnualBudget}' }
      ]
    }
  }
);

annotate EmployeeService.Employees with {
  employeeId        @title : '{i18n>labelEmployeeId}';
  fullName          @title : '{i18n>labelName}';
  firstName         @title : '{i18n>labelFirstName}';
  lastName          @title : '{i18n>labelLastName}';
  email             @title : '{i18n>labelEmail}';
  role              @title : '{i18n>labelRole}';
  status            @title : '{i18n>labelStatus}';
  hireDate          @title : '{i18n>labelHireDate}';
  salary            @title : '{i18n>labelSalary}' @Measures.ISOCurrency : currency_code;
  statusCriticality @UI.Hidden;
  isActiveForAction @UI.Hidden;
  department @(
    title  : '{i18n>labelDepartment}',
    Common : {
      Text            : department.name,
      TextArrangement : #TextOnly,
      ValueList       : {
        Label          : '{i18n>departmentsTitle}',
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
      TypeName       : '{i18n>employeeType}',
      TypeNamePlural : '{i18n>employeesTitle}',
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
      Title       : '{i18n>labelStatus}',
      Value       : status,
      Criticality : statusCriticality
    },
    DataPoint #Salary : {
      Title : '{i18n>labelAnnualSalary}',
      Value : salary
    },
    SelectionFields : [department_ID, status],
    LineItem : [
      { Value : employeeId,    Label : '{i18n>labelEmployeeId}' },
      { Value : fullName,      Label : '{i18n>labelName}' },
      { Value : role,          Label : '{i18n>labelRole}' },
      { Value : department_ID, Label : '{i18n>labelDepartment}' },
      { Value : status,        Label : '{i18n>labelStatus}', Criticality : statusCriticality, CriticalityRepresentation : #WithIcon },
      { Value : salary,        Label : '{i18n>labelSalary}' },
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
        Label  : '{i18n>labelEmployeeDetails}',
        Target : '@UI.FieldGroup#Details'
      },
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'EmployeeLeaves',
        Label  : '{i18n>leaveRequestsTitle}',
        Target : 'leaveRequests/@UI.LineItem#EmployeeLeaves'
      }
    ],
    FieldGroup #Details : {
      Data : [
        { Value : employeeId,    Label : '{i18n>labelEmployeeId}' },
        { Value : firstName,     Label : '{i18n>labelFirstName}' },
        { Value : lastName,      Label : '{i18n>labelLastName}' },
        { Value : email,         Label : '{i18n>labelEmail}' },
        { Value : role,          Label : '{i18n>labelRole}' },
        { Value : department_ID, Label : '{i18n>labelDepartment}' },
        { Value : status,        Label : '{i18n>labelStatus}', Criticality : statusCriticality },
        { Value : hireDate,      Label : '{i18n>labelHireDate}' },
        { Value : salary,        Label : '{i18n>labelSalary}' }
      ]
    }
  }
);

annotate EmployeeService.LeaveRequests with {
  type              @title : '{i18n>labelType}';
  startDate         @title : '{i18n>labelStartDate}';
  endDate           @title : '{i18n>labelEndDate}';
  days              @title : '{i18n>labelDays}';
  reason            @title : '{i18n>labelReason}';
  status            @title : '{i18n>labelStatus}';
  reviewerNote      @title : '{i18n>labelReviewerNote}';
  statusCriticality @UI.Hidden;
  isPendingAction   @UI.Hidden;
  employee @(
    title  : '{i18n>labelEmployee}',
    Common : {
      Text            : employee.fullName,
      TextArrangement : #TextOnly,
      ValueList       : {
        Label          : '{i18n>employeesTitle}',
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
      TypeName       : '{i18n>leaveRequestType}',
      TypeNamePlural : '{i18n>leaveRequestsTitle}',
      Title          : { Value : employee.fullName },
      Description    : { Value : type }
    },
    HeaderFacets : [
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'LeaveStatusKPI',
        Target : '@UI.DataPoint#LeaveStatus'
      },
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'LeaveDaysKPI',
        Target : '@UI.DataPoint#LeaveDays'
      }
    ],
    DataPoint #LeaveStatus : {
      Title       : '{i18n>labelStatus}',
      Value       : status,
      Criticality : statusCriticality
    },
    DataPoint #LeaveDays : {
      Title : '{i18n>labelDays}',
      Value : days
    },
    SelectionFields : [status, type],
    LineItem : [
      { Value : employee_ID,  Label : '{i18n>labelEmployee}' },
      { Value : type,         Label : '{i18n>labelType}' },
      { Value : startDate,    Label : '{i18n>labelStartDate}' },
      { Value : endDate,      Label : '{i18n>labelEndDate}' },
      { Value : days,         Label : '{i18n>labelDays}' },
      { Value : status,       Label : '{i18n>labelStatus}', Criticality : statusCriticality, CriticalityRepresentation : #WithIcon },
      { Value : reviewerNote, Label : '{i18n>labelReviewerNote}' },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.approve', Label : '{i18n>actionApprove}', Criticality : #Positive },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.decline', Label : '{i18n>actionDecline}', Criticality : #Negative },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.cancel',  Label : '{i18n>actionCancel}' }
    ],
    LineItem #EmployeeLeaves : [
      { Value : type,         Label : '{i18n>labelType}' },
      { Value : startDate,    Label : '{i18n>labelStartDate}' },
      { Value : endDate,      Label : '{i18n>labelEndDate}' },
      { Value : days,         Label : '{i18n>labelDays}' },
      { Value : status,       Label : '{i18n>labelStatus}', Criticality : statusCriticality, CriticalityRepresentation : #WithIcon },
      { Value : reviewerNote, Label : '{i18n>labelReviewerNote}' },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.approve', Label : '{i18n>actionApprove}', Criticality : #Positive },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.decline', Label : '{i18n>actionDecline}', Criticality : #Negative },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.cancel',  Label : '{i18n>actionCancel}' }
    ],
    Identification : [
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.approve', Label : '{i18n>actionApprove}', Criticality : #Positive },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.decline', Label : '{i18n>actionDecline}', Criticality : #Negative },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.cancel',  Label : '{i18n>actionCancel}' }
    ],
    Facets : [
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'LeaveDetails',
        Label  : '{i18n>labelLeaveDetails}',
        Target : '@UI.FieldGroup#LeaveDetails'
      }
    ],
    FieldGroup #LeaveDetails : {
      Data : [
        { Value : employee_ID,  Label : '{i18n>labelEmployee}' },
        { Value : type,         Label : '{i18n>labelType}' },
        { Value : startDate,    Label : '{i18n>labelStartDate}' },
        { Value : endDate,      Label : '{i18n>labelEndDate}' },
        { Value : days,         Label : '{i18n>labelDays}' },
        { Value : status,       Label : '{i18n>labelStatus}', Criticality : statusCriticality },
        { Value : reason,       Label : '{i18n>labelReason}' },
        { Value : reviewerNote, Label : '{i18n>labelReviewerNote}' }
      ]
    }
  }
);

annotate EmployeeService.AuditLogs with {
  createdAt  @title : '{i18n>labelTimestamp}';
  actor      @title : '{i18n>labelActor}';
  action     @title : '{i18n>labelAction}';
  entityName @title : '{i18n>labelEntity}';
  entityId   @title : '{i18n>labelEntityId}';
  details    @title : '{i18n>labelDetails}';
};

annotate EmployeeService.AuditLogs with @(
  title : '{i18n>auditLogsTitle}',
  UI    : {
    HeaderInfo : {
      TypeName       : '{i18n>auditLogType}',
      TypeNamePlural : '{i18n>auditLogsTitle}',
      Title          : { Value : action },
      Description    : { Value : entityName }
    },
    SelectionFields : [action, entityName],
    LineItem : [
      { Value : createdAt,  Label : '{i18n>labelTimestamp}' },
      { Value : actor,      Label : '{i18n>labelActor}' },
      { Value : action,     Label : '{i18n>labelAction}' },
      { Value : entityName, Label : '{i18n>labelEntity}' },
      { Value : entityId,   Label : '{i18n>labelEntityId}' },
      { Value : details,    Label : '{i18n>labelDetails}' }
    ]
  }
);

annotate EmployeeService.SalaryHistory with {
  effectiveAt    @title : '{i18n>labelEffectiveAt}';
  employee       @title : '{i18n>labelEmployee}';
  previousRole   @title : '{i18n>labelPreviousRole}';
  newRole        @title : '{i18n>labelNewRole}';
  previousSalary @title : '{i18n>labelPreviousSalary}';
  newSalary      @title : '{i18n>labelNewSalary}';
  changePct      @title : '{i18n>labelChangePct}';
  changedBy      @title : '{i18n>labelChangedBy}';
};

annotate EmployeeService.SalaryHistory with @(
  title : '{i18n>salaryHistoryTitle}',
  UI    : {
    HeaderInfo : {
      TypeName       : '{i18n>salaryChangeType}',
      TypeNamePlural : '{i18n>salaryHistoryTitle}',
      Title          : { Value : newRole },
      Description    : { Value : employee.employeeId }
    },
    SelectionFields : [employee_ID, changedBy],
    LineItem : [
      { Value : effectiveAt,         Label : '{i18n>labelEffectiveAt}' },
      { Value : employee.employeeId, Label : '{i18n>labelEmployeeId}' },
      { Value : previousRole,        Label : '{i18n>labelPreviousRole}' },
      { Value : newRole,             Label : '{i18n>labelNewRole}' },
      { Value : previousSalary,      Label : '{i18n>labelPreviousSalary}' },
      { Value : newSalary,           Label : '{i18n>labelNewSalary}' },
      { Value : changePct,           Label : '{i18n>labelChangePct}' },
      { Value : changedBy,           Label : '{i18n>labelChangedBy}' }
    ]
  }
);

annotate EmployeeService.PerformanceReviews with {
  statusCriticality @UI.Hidden;
  isDraftAction     @UI.Hidden;
  isSubmittedAction @UI.Hidden;
  employee          @title : '{i18n>labelEmployee}';
  reviewer          @title : '{i18n>labelReviewer}';
  period            @title : '{i18n>labelPeriod}';
  rating            @title : '{i18n>labelRating}';
  summary           @title : '{i18n>labelSummary}';
  goals             @title : '{i18n>labelGoals}';
  status            @title : '{i18n>labelStatus}';
};

annotate EmployeeService.PerformanceReviews with @(
  title : '{i18n>reviewsTitle}',
  UI    : {
    HeaderInfo : {
      TypeName       : '{i18n>reviewType}',
      TypeNamePlural : '{i18n>reviewsTitle}',
      Title          : { Value : period },
      Description    : { Value : employee.fullName }
    },
    SelectionFields : [status, period, employee_ID],
    LineItem : [
      { Value : period,            Label : '{i18n>labelPeriod}' },
      { Value : employee.fullName, Label : '{i18n>labelEmployee}' },
      { Value : reviewer.fullName, Label : '{i18n>labelReviewer}' },
      { Value : rating,            Label : '{i18n>labelRating}' },
      { Value : status,            Label : '{i18n>labelStatus}', Criticality : statusCriticality, CriticalityRepresentation : #WithIcon },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.submit',   Label : '{i18n>actionSubmit}',   Criticality : #Positive },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.complete', Label : '{i18n>actionComplete}', Criticality : #Positive }
    ],
    Identification : [
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.submit',   Label : '{i18n>actionSubmit}',   Criticality : #Positive },
      { $Type : 'UI.DataFieldForAction', Action : 'EmployeeService.complete', Label : '{i18n>actionComplete}', Criticality : #Positive }
    ],
    Facets : [
      {
        $Type  : 'UI.ReferenceFacet',
        ID     : 'ReviewDetails',
        Label  : '{i18n>labelReviewDetails}',
        Target : '@UI.FieldGroup#ReviewDetails'
      }
    ],
    FieldGroup #ReviewDetails : {
      Data : [
        { Value : employee_ID, Label : '{i18n>labelEmployee}' },
        { Value : reviewer_ID, Label : '{i18n>labelReviewer}' },
        { Value : period,      Label : '{i18n>labelPeriod}' },
        { Value : rating,      Label : '{i18n>labelRating}' },
        { Value : status,      Label : '{i18n>labelStatus}', Criticality : statusCriticality },
        { Value : summary,     Label : '{i18n>labelSummary}' },
        { Value : goals,       Label : '{i18n>labelGoals}' }
      ]
    }
  }
);
