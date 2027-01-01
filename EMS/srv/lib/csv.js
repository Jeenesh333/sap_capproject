const FORMULA_PREFIX_RE = /^[\s\r\n]*[=+\-@]|^[\t\r\n]/;
const NEEDS_QUOTE_RE = /[",\r\n]/;

function csvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);

  const str = String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    return `"'${str.replace(/"/g, '""')}"`;
  }
  if (NEEDS_QUOTE_RE.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(','));
  }
  return lines.join('\r\n');
}

module.exports = { csvCell, toCsv };
