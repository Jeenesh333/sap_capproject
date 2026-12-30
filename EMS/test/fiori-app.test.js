const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WEBAPP = path.resolve(__dirname, '..', 'app', 'employees', 'webapp');

describe('EMS Fiori Elements V4 app descriptor', () => {
  it('defines a valid manifest.json targeting /api/ems/ with ListReport and ObjectPage routes', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(WEBAPP, 'manifest.json'), 'utf8'));
    assert.equal(manifest['sap.app'].id, 'ems.employees');
    assert.equal(manifest['sap.app'].dataSources.mainService.uri, '/api/ems/');
    assert.equal(manifest['sap.app'].dataSources.mainService.settings.odataVersion, '4.0');

    const targets = manifest['sap.ui5'].routing.targets;
    assert.equal(targets.EmployeesList.name, 'sap.fe.templates.ListReport');
    assert.equal(targets.EmployeesList.options.settings.entitySet, 'Employees');
    assert.equal(targets.EmployeesObjectPage.name, 'sap.fe.templates.ObjectPage');
    assert.equal(targets.EmployeesObjectPage.options.settings.entitySet, 'Employees');
  });

  it('includes matching Component.js and i18n.properties', () => {
    const component = fs.readFileSync(path.join(WEBAPP, 'Component.js'), 'utf8');
    assert.match(component, /sap\/fe\/core\/AppComponent/);
    assert.match(component, /ems\.employees\.Component/);

    const i18n = fs.readFileSync(path.join(WEBAPP, 'i18n', 'i18n.properties'), 'utf8');
    assert.match(i18n, /^appTitle=/m);
    assert.match(i18n, /^appDescription=/m);
  });
});
