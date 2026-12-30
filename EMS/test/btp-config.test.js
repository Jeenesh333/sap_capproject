const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const BUILTIN_ROLES = new Set(['authenticated-user', 'any', 'system-user', 'internal-user']);

function extractCdsRoles(cdsSource) {
  const roles = new Set();
  for (const match of cdsSource.matchAll(/@requires:\s*(?:'([^']+)'|\[([^\]]+)\])/g)) {
    const raw = match[1] ? `'${match[1]}'` : match[2];
    for (const r of raw.matchAll(/'([^']+)'/g)) {
      if (!BUILTIN_ROLES.has(r[1])) roles.add(r[1]);
    }
  }
  for (const match of cdsSource.matchAll(/\bto:\s*(?:'([^']+)'|\[([^\]]+)\])/g)) {
    const raw = match[1] ? `'${match[1]}'` : match[2];
    for (const r of raw.matchAll(/'([^']+)'/g)) {
      if (!BUILTIN_ROLES.has(r[1])) roles.add(r[1]);
    }
  }
  return roles;
}

describe('EMS BTP deployment configuration', () => {
  it('xs-security.json defines consistent scopes, role-templates, and role-collections matching ems-service.cds', () => {
    const raw = fs.readFileSync(path.join(ROOT, 'xs-security.json'), 'utf8');
    const xs = JSON.parse(raw);
    assert.equal(xs.xsappname, 'ems');
    assert.equal(xs['tenant-mode'], 'dedicated');

    const scopeNames = new Set((xs.scopes || []).map((s) => s.name));
    const templates = xs['role-templates'] || [];
    const templateByName = new Map(templates.map((t) => [t.name, t]));
    const cdsSource = fs.readFileSync(path.join(ROOT, 'srv', 'ems-service.cds'), 'utf8');

    for (const role of extractCdsRoles(cdsSource)) {
      assert.ok(scopeNames.has(`$XSAPPNAME.${role}`), `missing scope $XSAPPNAME.${role}`);
      const tpl = templateByName.get(role);
      assert.ok(tpl, `missing role-template ${role}`);
      assert.ok(tpl['scope-references'].includes(`$XSAPPNAME.${role}`), `template ${role} missing its scope`);
    }

    for (const tpl of templates) {
      for (const ref of tpl['scope-references'] || []) {
        assert.ok(scopeNames.has(ref), `template ${tpl.name} references unknown scope ${ref}`);
      }
    }

    for (const col of xs['role-collections'] || []) {
      for (const ref of col['role-template-references'] || []) {
        const name = ref.replace('$XSAPPNAME.', '');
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
