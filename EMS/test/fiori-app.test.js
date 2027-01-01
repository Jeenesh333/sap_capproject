const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cds = require('@sap/cds');

const EMS_ROOT = path.resolve(__dirname, '..');
const WEBAPP = path.join(EMS_ROOT, 'app', 'employees', 'webapp');

function parseProperties(filePath) {
  const map = new Map();
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) map.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
  }
  return map;
}

describe('EMS Fiori Elements V4 app', () => {
  it('defines a valid manifest.json targeting /api/ems/ with ListReport and ObjectPage routes', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(WEBAPP, 'manifest.json'), 'utf8'));
    assert.equal(manifest['sap.app'].id, 'ems.employees');
    assert.equal(manifest['sap.app'].dataSources.mainService.uri, '/api/ems/');
    assert.equal(manifest['sap.app'].dataSources.mainService.settings.odataVersion, '4.0');
    assert.equal(manifest['sap.app'].dataSources.mainService.settings.localUri, undefined);
    assert.equal(manifest['sap.ui5'].flexEnabled, true);

    const targets = manifest['sap.ui5'].routing.targets;
    for (const entity of ['Employees', 'Departments', 'LeaveRequests', 'PerformanceReviews']) {
      assert.equal(targets[`${entity}List`].name, 'sap.fe.templates.ListReport');
      assert.equal(targets[`${entity}List`].options.settings.contextPath, `/${entity}`);
      assert.equal(targets[`${entity}List`].options.settings.entitySet, undefined);
      assert.equal(targets[`${entity}List`].options.settings.variantManagement, 'Page');
      assert.equal(targets[`${entity}ObjectPage`].name, 'sap.fe.templates.ObjectPage');
      assert.equal(targets[`${entity}ObjectPage`].options.settings.contextPath, `/${entity}`);
      assert.equal(targets[`${entity}ObjectPage`].options.settings.entitySet, undefined);
    }

    const appI18n = parseProperties(path.join(WEBAPP, 'i18n', 'i18n.properties'));
    for (const match of JSON.stringify(manifest).matchAll(/\{\{([^}]+)\}\}/g)) {
      assert.ok(appI18n.has(match[1]), `missing app i18n key: ${match[1]}`);
    }
  });

  it('includes Component.js and runnable index.html with sap_horizon and LocalStorageConnector', () => {
    const component = fs.readFileSync(path.join(WEBAPP, 'Component.js'), 'utf8');
    assert.match(component, /sap\/fe\/core\/AppComponent/);
    assert.match(component, /ems\.employees\.Component/);

    const indexHtml = fs.readFileSync(path.join(WEBAPP, 'index.html'), 'utf8');
    assert.match(indexHtml, /sap-ui-core\.js/);
    assert.match(indexHtml, /sap_horizon/);
    assert.match(indexHtml, /ems\.employees/);
    assert.match(indexHtml, /LocalStorageConnector/);
    assert.match(indexHtml, /data-sap-ui-xx-componentPreload="off"/);

    const launchpad = fs.readFileSync(path.join(EMS_ROOT, 'app', 'launchpad.html'), 'utf8');
    assert.match(launchpad, /#\/Departments/);
    assert.match(launchpad, /#\/LeaveRequests/);
    assert.match(launchpad, /#\/PerformanceReviews/);
  });

  it('resolves every {i18n>...} token and emits exact EDMX V4 bindings', async () => {
    const annotations = fs.readFileSync(path.join(EMS_ROOT, 'app', 'annotations.cds'), 'utf8');
    const i18n = parseProperties(path.join(EMS_ROOT, '_i18n', 'i18n.properties'));
    const tokens = [...annotations.matchAll(/\{i18n>([^}]+)\}/g)].map((m) => m[1]);
    assert.ok(tokens.length >= 20, 'expected full i18n label coverage in annotations.cds');
    for (const key of new Set(tokens)) {
      assert.ok(i18n.has(key), `missing root _i18n key: ${key}`);
    }

    const model = await cds.load([
      path.join(EMS_ROOT, 'srv', 'ems-service.cds'),
      path.join(EMS_ROOT, 'app', 'annotations.cds'),
    ]);
    const edmx = cds.compile.to.edmx(model, { service: 'EmployeeService', version: 'v4' });

    for (const action of ['promote', 'transfer', 'terminate']) {
      assert.match(
        edmx,
        new RegExp(
          `<Annotations Target="EmployeeService\\.${action}\\(EmployeeService\\.Employees\\)">\\s*(?:<Annotation[^>]*/>\\s*)*<Annotation Term="Core\\.OperationAvailable" Path="in/isActiveForAction"/>`
        ),
        `missing OperationAvailable for Employees.${action}`
      );
    }
    for (const action of ['approve', 'decline', 'cancel']) {
      assert.match(
        edmx,
        new RegExp(
          `<Annotations Target="EmployeeService\\.${action}\\(EmployeeService\\.LeaveRequests\\)">\\s*(?:<Annotation[^>]*/>\\s*)*<Annotation Term="Core\\.OperationAvailable" Path="in/isPendingAction"/>`
        ),
        `missing OperationAvailable for LeaveRequests.${action}`
      );
    }
    assert.match(
      edmx,
      /<Annotations Target="EmployeeService\.submit\(EmployeeService\.PerformanceReviews\)">\s*(?:<Annotation[^>]*\/>\s*)*<Annotation Term="Core\.OperationAvailable" Path="in\/isDraftAction"\/>/,
      'missing OperationAvailable for PerformanceReviews.submit'
    );
    assert.match(
      edmx,
      /<Annotations Target="EmployeeService\.complete\(EmployeeService\.PerformanceReviews\)">\s*(?:<Annotation[^>]*\/>\s*)*<Annotation Term="Core\.OperationAvailable" Path="in\/isSubmittedAction"\/>/,
      'missing OperationAvailable for PerformanceReviews.complete'
    );

    for (const target of [
      'EmployeeService.Employees/statusCriticality',
      'EmployeeService.Employees/isActiveForAction',
      'EmployeeService.LeaveRequests/statusCriticality',
      'EmployeeService.LeaveRequests/isPendingAction',
      'EmployeeService.PerformanceReviews/statusCriticality',
      'EmployeeService.PerformanceReviews/isDraftAction',
      'EmployeeService.PerformanceReviews/isSubmittedAction',
    ]) {
      assert.match(
        edmx,
        new RegExp(`<Annotations Target="${target}">\\s*(?:<Annotation[^>]*/>\\s*)*<Annotation Term="UI\\.Hidden" Bool="true"/>`),
        `missing UI.Hidden for ${target}`
      );
    }

    for (const target of ['EmployeeService.Departments/budget', 'EmployeeService.Employees/salary']) {
      assert.match(
        edmx,
        new RegExp(`<Annotations Target="${target}">\\s*(?:<Annotation[^>]*/>\\s*)*<Annotation Term="Measures\\.ISOCurrency" Path="currency_code"/>`),
        `missing ISOCurrency for ${target}`
      );
    }

    for (const target of [
      'EmployeeService.Departments/code',
      'EmployeeService.Employees/fullName',
      'EmployeeService.Employees/salary',
      'EmployeeService.LeaveRequests/status',
      'EmployeeService.SalaryHistory/changedBy',
      'EmployeeService.PerformanceReviews/period',
    ]) {
      assert.match(
        edmx,
        new RegExp(`<Annotations Target="${target}">\\s*(?:<Annotation[^>]*/>\\s*)*<Annotation Term="Common\\.Label"`),
        `missing element-level Common.Label for ${target}`
      );
    }

    assert.match(edmx, /EmployeeLeaves/);
  });
});
