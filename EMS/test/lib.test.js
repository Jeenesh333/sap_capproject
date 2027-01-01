const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  DAY_MS,
  ANNUAL_LEAVE_ALLOWANCE,
  extractId,
  parseIsoDate,
  formatUtcDate,
  round2,
  fullNameOf,
  isValidEmail,
} = require('../srv/lib/utils');
const { csvCell, toCsv } = require('../srv/lib/csv');

describe('EMS srv/lib/utils', () => {
  it('exposes expected constants', () => {
    assert.equal(DAY_MS, 86400000);
    assert.equal(ANNUAL_LEAVE_ALLOWANCE, 20);
  });

  it('extractId handles object and string params', () => {
    assert.equal(extractId({ ID: 'abc-123' }), 'abc-123');
    assert.equal(extractId('raw-id'), 'raw-id');
    assert.equal(extractId(null), null);
  });

  it('parseIsoDate accepts valid calendar dates including leap days and rejects invalid ones', () => {
    assert.equal(formatUtcDate(parseIsoDate('2024-02-29')), '2024-02-29');
    assert.equal(parseIsoDate('2026-02-29'), null);
    assert.equal(parseIsoDate('2026-02-30'), null);
    assert.equal(parseIsoDate('2026-1-5'), null);
    assert.equal(parseIsoDate(null), null);
  });

  it('round2 rounds floating point values to 2 decimals', () => {
    assert.equal(round2(10.005), 10.01);
    assert.equal(round2('24.994'), 24.99);
    assert.equal(round2(1 / 3 * 100), 33.33);
  });

  it('fullNameOf joins present name parts', () => {
    assert.equal(fullNameOf({ firstName: 'Maya', lastName: 'Patel' }), 'Maya Patel');
    assert.equal(fullNameOf({ firstName: 'Cher', lastName: '' }), 'Cher');
    assert.equal(fullNameOf({}), '');
  });

  it('isValidEmail validates trimmed email strings', () => {
    assert.equal(isValidEmail('alice@example.com'), true);
    assert.equal(isValidEmail('  alice@example.com  '), true);
    assert.equal(isValidEmail('not-an-email'), false);
    assert.equal(isValidEmail(''), false);
    assert.equal(isValidEmail(null), false);
  });
});

describe('EMS srv/lib/csv', () => {
  it('leaves plain cells unquoted and escapes commas, quotes, and newlines', () => {
    assert.equal(csvCell('Alice'), 'Alice');
    assert.equal(csvCell('Patel, Maya'), '"Patel, Maya"');
    assert.equal(csvCell('Lead "Core" Dev'), '"Lead ""Core"" Dev"');
    assert.equal(csvCell('Line1\nLine2'), '"Line1\nLine2"');
    assert.equal(csvCell(null), '');
    assert.equal(csvCell(undefined), '');
  });

  it('neutralizes spreadsheet formula injection prefixes including leading whitespace and newlines', () => {
    for (const value of ['=1+1', '+SUM(A1)', '-10+20', '@cmd', '\t=1', '\r=1', '\n=CMD()', '  =1+1', ' +foo']) {
      const escaped = csvCell(value);
      assert.equal(escaped.startsWith('"\''), true, `expected leading single quote for ${JSON.stringify(value)}`);
      assert.equal(escaped.endsWith('"'), true);
    }
    assert.equal(csvCell(-42), '-42');
    assert.equal(csvCell(125000), '125000');
  });

  it('toCsv produces CRLF-separated header and rows', () => {
    const out = toCsv(
      ['employeeId', 'fullName', 'salary'],
      [
        ['EMP-1', 'Maya Patel', 130000],
        ['EMP-2', '=HYPERLINK("x")', 90000],
      ]
    );
    assert.equal(
      out,
      'employeeId,fullName,salary\r\nEMP-1,Maya Patel,130000\r\nEMP-2,"\'=HYPERLINK(""x"")",90000'
    );
  });
});
