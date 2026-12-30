const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const EXPECTED_ROLES = ['Employee', 'Manager', 'HRAdmin'];

describe('EMS BTP deployment configuration', () => {
  it('xs-security.json defines scopes, role-templates, and role-collections matching ems-service.cds roles', () => {
    const raw = fs.readFileSync(path.join(ROOT, 'xs-security.json'), 'utf8');
    const xs = JSON.parse(raw);
    assert.equal(xs.xsappname, 'ems');
    assert.equal(xs['tenant-mode'], 'dedicated');

    const scopeNames = new Set((xs.scopes || []).map((s) => s.name));
    const templateNames = new Set((xs['role-templates'] || []).map((t) => t.name));
    const cdsSource = fs.readFileSync(path.join(ROOT, 'srv', 'ems-service.cds'), 'utf8');

    for (const role of EXPECTED_ROLES) {
      assert.ok(scopeNames.has(`$XSAPPNAME.${role}`), `missing scope $XSAPPNAME.${role}`);
      assert.ok(templateNames.has(role), `missing role-template ${role}`);
    }
    // Every non-builtin role referenced in ems-service.cds must exist in xs-security.json
    const cdsRoles = [...cdsSource.matchAll(/'(HRAdmin|Manager|Employee)'/g)].map((m) => m[1]);
    for (const role of new Set(cdsRoles)) {
      assert.ok(templateNames.has(role), `CDS role ${role} missing in xs-security.json`);
    }

    const hrCollection = (xs['role-collections'] || []).find((c) => c.name === 'EMS_HRAdmin');
    assert.ok(hrCollection);
    assert.ok(hrCollection['role-template-references'].includes('$XSAPPNAME.HRAdmin'));
    assert.ok(hrCollection['role-template-references'].includes('$XSAPPNAME.Manager'));
  });

  it('mta.yaml declares ems-srv, ems-db-deployer, ems-db, and ems-auth referencing xs-security.json', () => {
    const yaml = fs.readFileSync(path.join(ROOT, 'mta.yaml'), 'utf8');
    assert.match(yaml, /_schema-version:\s*["']?3\.2["']?/);
    assert.match(yaml, /^ID:\s*ems\s*$/m);
    assert.match(yaml, /name:\s*ems-srv/);
    assert.match(yaml, /name:\s*ems-db-deployer/);
    assert.match(yaml, /name:\s*ems-db/);
    assert.match(yaml, /name:\s*ems-auth/);
    assert.match(yaml, /path:\s*\.\/xs-security\.json/);
    assert.match(yaml, /service:\s*xsuaa/);
    assert.match(yaml, /service:\s*hana/);
  });
});
