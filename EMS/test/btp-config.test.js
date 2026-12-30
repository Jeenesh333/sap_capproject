const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cds = require('@sap/cds');

const ROOT = path.resolve(__dirname, '..');
const BUILTIN_ROLES = new Set(['authenticated-user', 'any', 'system-user', 'internal-user']);

async function extractCdsRolesFromCsn() {
  const csn = await cds.load(path.join(ROOT, 'srv', 'ems-service.cds'));
  const roles = new Set();
  const addRole = (r) => {
    if (typeof r === 'string' && !BUILTIN_ROLES.has(r)) roles.add(r);
  };
  const visit = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    if (obj['@requires']) {
      const req = obj['@requires'];
      if (Array.isArray(req)) req.forEach(addRole);
      else addRole(req);
    }
    if (Array.isArray(obj['@restrict'])) {
      for (const rule of obj['@restrict']) {
        if (Array.isArray(rule.to)) rule.to.forEach(addRole);
        else addRole(rule.to);
      }
    }
    if (obj.actions && typeof obj.actions === 'object') {
      Object.values(obj.actions).forEach(visit);
    }
  };
  Object.values(csn.definitions || {}).forEach(visit);
  return roles;
}

describe('EMS BTP deployment configuration', () => {
  it('xs-security.json defines consistent scopes, role-templates, and role-collections matching compiled CSN', async () => {
    const raw = fs.readFileSync(path.join(ROOT, 'xs-security.json'), 'utf8');
    const xs = JSON.parse(raw);
    assert.equal(xs.xsappname, 'ems');
    assert.equal(xs['tenant-mode'], 'dedicated');

    const scopeNames = new Set((xs.scopes || []).map((s) => s.name));
    const templates = xs['role-templates'] || [];
    const templateByName = new Map(templates.map((t) => [t.name, t]));
    const cdsRoles = await extractCdsRolesFromCsn();
    assert.ok(cdsRoles.size > 0, 'expected at least one custom CDS role');

    for (const role of cdsRoles) {
      assert.ok(scopeNames.has(`$XSAPPNAME.${role}`), `missing scope $XSAPPNAME.${role}`);
      const tpl = templateByName.get(role);
      assert.ok(tpl, `missing role-template ${role}`);
      assert.ok(tpl['scope-references'].includes(`$XSAPPNAME.${role}`), `template ${role} missing its scope`);
    }

    for (const tpl of templates) {
      for (const ref of tpl['scope-references'] || []) {
        assert.ok(ref.startsWith('$XSAPPNAME.'), `scope ref ${ref} must start with $XSAPPNAME.`);
        assert.ok(scopeNames.has(ref), `template ${tpl.name} references unknown scope ${ref}`);
      }
    }

    for (const col of xs['role-collections'] || []) {
      for (const ref of col['role-template-references'] || []) {
        assert.ok(ref.startsWith('$XSAPPNAME.'), `template ref ${ref} must start with $XSAPPNAME.`);
        const name = ref.slice('$XSAPPNAME.'.length);
        assert.ok(templateByName.has(name), `collection ${col.name} references unknown template ${ref}`);
      }
    }
  });

  it('mta.yaml declares ems-srv, ems-db-deployer, ems-db, ems-auth, and /health/ready check', () => {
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
    assert.match(yaml, /health-check-type:\s*http/);
    assert.match(yaml, /health-check-http-endpoint:\s*\/health\/ready/);
  });
});
