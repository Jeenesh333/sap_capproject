const MAX_IMPORT_ROWS = 200;
const MAX_IMPORT_BYTES = 256 * 1024;
const REQUIRED_HEADERS = Object.freeze([
  'employeeId',
  'firstName',
  'lastName',
  'email',
  'role',
  'hireDate',
  'salary',
  'departmentCode',
]);

function parseCsvRecords(rawText) {
  const raw = String(rawText ?? '');
  if (Buffer.byteLength(raw, 'utf8') > MAX_IMPORT_BYTES) {
    throw new Error(`CSV input exceeds maximum size of ${MAX_IMPORT_BYTES} bytes.`);
  }
  const text = raw.replace(/^\uFEFF/, '');
  if (!text.trim()) {
    throw new Error('CSV input is empty.');
  }

  const records = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let lineNumber = 1;
  let rowStartLine = 1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\n') lineNumber++;
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) {
        records.push({ rowNumber: rowStartLine, values: row });
      }
      row = [];
      lineNumber++;
      rowStartLine = lineNumber;
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new Error(`Unterminated quote in CSV near line ${rowStartLine}.`);
  }

  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) {
    records.push({ rowNumber: rowStartLine, values: row });
  }

  return records;
}

function parseCsv(rawText) {
  const records = parseCsvRecords(rawText);
  if (records.length === 0) {
    throw new Error('CSV input is empty.');
  }

  const headers = records[0].values.map((h) => h.trim());
  const dataRecords = records.slice(1);
  if (dataRecords.length > MAX_IMPORT_ROWS) {
    throw new Error(`CSV exceeds maximum of ${MAX_IMPORT_ROWS} data rows.`);
  }

  const rows = dataRecords.map(({ rowNumber, values }) => {
    const data = {};
    for (let i = 0; i < headers.length; i++) {
      data[headers[i]] = values[i] !== undefined ? values[i].trim() : '';
    }
    return { rowNumber, columnCount: values.length, data };
  });

  return { headers, rows };
}

module.exports = {
  MAX_IMPORT_ROWS,
  MAX_IMPORT_BYTES,
  REQUIRED_HEADERS,
  parseCsv,
};
