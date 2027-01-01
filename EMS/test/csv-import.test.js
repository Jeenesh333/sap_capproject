const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseCsv, MAX_IMPORT_ROWS, MAX_IMPORT_BYTES, REQUIRED_HEADERS } = require('../srv/lib/csv-import');

describe('EMS srv/lib/csv-import', () => {
  it('parses RFC 4180 CSV with quoted commas, escaped quotes, CRLF, and blank lines', () => {
    const csv = [
      'employeeId,firstName,lastName,email,role,hireDate,salary,departmentCode',
      'EMP-2001,"Riya ""R""",Singh,riya@example.com,"Engineer, Senior",2026-01-10,105000.50,ENG',
      '',
      'EMP-2002,Dev,Rao,dev@example.com,QA Lead,2026-02-01,88000,HR',
      '',
    ].join('\r\n');

    const { headers, rows } = parseCsv(csv);
    assert.deepEqual(headers, REQUIRED_HEADERS);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].rowNumber, 2);
    assert.equal(rows[0].data.firstName, 'Riya "R"');
    assert.equal(rows[0].data.role, 'Engineer, Senior');
    assert.equal(rows[1].rowNumber, 4);
    assert.equal(rows[1].data.departmentCode, 'HR');
  });

  it('rejects empty CSV, unterminated quotes, and inputs exceeding MAX_IMPORT_ROWS', () => {
    assert.throws(() => parseCsv(''), /empty/i);
    assert.throws(() => parseCsv('a,b\n"unterminated,1'), /quote/i);

    const header = REQUIRED_HEADERS.join(',');
    const tooMany = [header, ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `E-${i},A,B,e${i}@example.com,Dev,2026-01-01,50000,ENG`)].join('\n');
    assert.throws(() => parseCsv(tooMany), /maximum/i);
    assert.throws(() => parseCsv(`${header}\n${'x'.repeat(MAX_IMPORT_BYTES)}`), /maximum size/i);
  });

  it('supports BOM-prefixed UTF-8 headers and LF line endings', () => {
    const csv = '\uFEFFemployeeId,firstName,lastName,email,role,hireDate,salary,departmentCode\nEMP-3001,Ana,Lee,ana@example.com,PM,2026-03-01,99000,FIN';
    const { headers, rows } = parseCsv(csv);
    assert.equal(headers[0], 'employeeId');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].data.employeeId, 'EMP-3001');
  });
});
