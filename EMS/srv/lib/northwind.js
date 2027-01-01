const { parseIsoDate, formatUtcDate, fullNameOf } = require('./utils');

const DEFAULT_NORTHWIND_URL = 'https://services.odata.org/V4/Northwind/Northwind.svc/';
const DEFAULT_TIMEOUT_MS = 8000;
const MAX_NORTHWIND_ID = 9999999999999; // NW-<id> fits within ems.Employees.employeeId String(16)
const SELECT_FIELDS = 'EmployeeID,FirstName,LastName,Title,HireDate,City,Country';
const CUSTOMER_SELECT_FIELDS = 'CustomerID,CompanyName,ContactName,ContactTitle,City,Country,Phone';

// Deterministic sample fixture used ONLY when NORTHWIND_MOCK=true (e.g., CI/tests).
const MOCK_EMPLOYEES = Object.freeze([
  Object.freeze({
    EmployeeID: 1,
    FirstName: 'Nancy',
    LastName: 'Davolio',
    Title: 'Sales Representative',
    HireDate: '1992-05-01T00:00:00Z',
    City: 'Seattle',
    Country: 'USA',
  }),
  Object.freeze({
    EmployeeID: 2,
    FirstName: 'Andrew',
    LastName: 'Fuller',
    Title: 'Vice President, Sales',
    HireDate: '1992-08-14T00:00:00Z',
    City: 'Tacoma',
    Country: 'USA',
  }),
  Object.freeze({
    EmployeeID: 3,
    FirstName: 'Janet',
    LastName: 'Leverling',
    Title: 'Sales Representative',
    HireDate: '1992-04-01T00:00:00Z',
    City: 'Kirkland',
    Country: 'USA',
  }),
]);

const MOCK_CUSTOMERS = Object.freeze([
  Object.freeze({
    CustomerID: 'ALFKI',
    CompanyName: 'Alfreds Futterkiste',
    ContactName: 'Maria Anders',
    ContactTitle: 'Sales Representative',
    City: 'Berlin',
    Country: 'Germany',
    Phone: '030-0074321',
  }),
  Object.freeze({
    CustomerID: 'ANATR',
    CompanyName: 'Ana Trujillo Emparedados y helados',
    ContactName: 'Ana Trujillo',
    ContactTitle: 'Owner',
    City: 'México D.F.',
    Country: 'Mexico',
    Phone: '(5) 555-4729',
  }),
  Object.freeze({
    CustomerID: 'BERGS',
    CompanyName: 'Berglunds snabbköp',
    ContactName: 'Christina Berglund',
    ContactTitle: 'Order Administrator',
    City: 'Luleå',
    Country: 'Sweden',
    Phone: '0921-12 34 65',
  }),
  Object.freeze({
    CustomerID: 'BONAP',
    CompanyName: "Bon app'",
    ContactName: 'Laurence Lebihan',
    ContactTitle: 'Owner',
    City: 'Marseille',
    Country: 'France',
    Phone: '91.24.45.40',
  }),
]);

class NorthwindError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'NorthwindError';
    this.status = status;
  }
}

function normalizeBaseUrl(rawUrl) {
  const url = String(rawUrl || DEFAULT_NORTHWIND_URL).trim();
  return url.endsWith('/') ? url : `${url}/`;
}

function normalizeHireDate(rawDate) {
  if (typeof rawDate === 'string' && rawDate.length >= 10) {
    const datePart = rawDate.slice(0, 10);
    if (parseIsoDate(datePart)) return datePart;
  }
  const now = new Date();
  return formatUtcDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())));
}

function clip(value, maxLen) {
  return String(value ?? '').trim().slice(0, maxLen);
}

function toPositiveInt(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 && value <= MAX_NORTHWIND_ID ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^[1-9]\d*$/.test(trimmed)) return null;
    const num = Number(trimmed);
    return Number.isSafeInteger(num) && num <= MAX_NORTHWIND_ID ? num : null;
  }
  return null;
}

function mapNorthwindEmployee(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new NorthwindError(502, 'Northwind returned an unexpected employee record.');
  }
  const northwindId = toPositiveInt(raw.EmployeeID);
  if (!northwindId) {
    throw new NorthwindError(502, 'Northwind returned an invalid EmployeeID.');
  }
  const firstName = clip(raw.FirstName, 60) || 'Unknown';
  const lastName = clip(raw.LastName, 60) || `NW${northwindId}`;
  return {
    northwindId,
    firstName,
    lastName,
    fullName: fullNameOf({ firstName, lastName }),
    title: clip(raw.Title, 80) || 'External Hire',
    hireDate: normalizeHireDate(raw.HireDate),
    city: clip(raw.City, 60) || null,
    country: clip(raw.Country, 60) || null,
  };
}

function sanitizeEmailToken(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function buildSyntheticEmail({ northwindId, firstName, lastName }) {
  const suffix = `.nw${northwindId}@example.com`;
  const maxLocalBase = Math.max(1, 120 - suffix.length);
  const first = sanitizeEmailToken(firstName) || 'employee';
  const last = sanitizeEmailToken(lastName);
  const rawLocal = last ? `${first}.${last}` : first;
  return `${rawLocal.slice(0, maxLocalBase)}${suffix}`;
}

function parseNorthwindId(value) {
  const id = toPositiveInt(value);
  if (!id) {
    throw new NorthwindError(400, `northwindId must be an integer between 1 and ${MAX_NORTHWIND_ID}.`);
  }
  return id;
}

function resolveOptions(opts = {}) {
  const mock = opts.mock !== undefined ? Boolean(opts.mock) : process.env.NORTHWIND_MOCK === 'true';
  const baseUrl = normalizeBaseUrl(opts.baseUrl || process.env.NORTHWIND_URL);
  const parsedTimeout = Number(opts.timeoutMs);
  const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : DEFAULT_TIMEOUT_MS;
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  return { mock, baseUrl, timeoutMs, fetchImpl };
}

async function fetchJson(url, { timeoutMs, fetchImpl, notFoundStatus = null }) {
  if (typeof fetchImpl !== 'function') {
    throw new NorthwindError(502, 'HTTP fetch is not available in this Node.js runtime.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (notFoundStatus !== null && res.status === 404) {
      throw new NorthwindError(notFoundStatus, 'Northwind employee not found.');
    }
    if (!res.ok) {
      throw new NorthwindError(502, `Northwind service returned HTTP ${res.status}.`);
    }
    try {
      return await res.json();
    } catch {
      throw new NorthwindError(502, 'Northwind service returned invalid JSON.');
    }
  } catch (err) {
    if (err instanceof NorthwindError) throw err;
    if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
      throw new NorthwindError(502, `Northwind request timed out after ${timeoutMs}ms.`);
    }
    throw new NorthwindError(502, `Failed to reach Northwind OData service: ${err?.message || 'network error'}`);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchNorthwindEmployees(opts = {}) {
  const { mock, baseUrl, timeoutMs, fetchImpl } = resolveOptions(opts);
  if (mock) return MOCK_EMPLOYEES.map(mapNorthwindEmployee);

  // Northwind Employees has 9 records; add @odata.nextLink pagination if reusing against larger feeds.
  const url = `${baseUrl}Employees?$select=${SELECT_FIELDS}&$orderby=EmployeeID`;
  const payload = await fetchJson(url, { timeoutMs, fetchImpl });
  if (!payload || !Array.isArray(payload.value)) {
    throw new NorthwindError(502, 'Northwind service response is missing the OData value array.');
  }
  return payload.value.map(mapNorthwindEmployee);
}

async function fetchNorthwindEmployee(rawId, opts = {}) {
  const id = parseNorthwindId(rawId);
  const { mock, baseUrl, timeoutMs, fetchImpl } = resolveOptions(opts);
  if (mock) {
    const found = MOCK_EMPLOYEES.find((e) => e.EmployeeID === id);
    if (!found) throw new NorthwindError(404, `Northwind employee ${id} not found.`);
    return mapNorthwindEmployee(found);
  }

  const url = `${baseUrl}Employees(${encodeURIComponent(String(id))})?$select=${SELECT_FIELDS}`;
  const payload = await fetchJson(url, { timeoutMs, fetchImpl, notFoundStatus: 404 });
  return mapNorthwindEmployee(payload);
}

function mapNorthwindCustomer(raw) {
  if (!raw || typeof raw !== 'object' || !raw.CustomerID) {
    throw new NorthwindError(502, 'Northwind returned an unexpected customer record.');
  }
  return {
    customerId: clip(raw.CustomerID, 16),
    companyName: clip(raw.CompanyName, 120) || 'Unknown',
    contactName: clip(raw.ContactName, 80) || null,
    contactTitle: clip(raw.ContactTitle, 80) || null,
    city: clip(raw.City, 60) || null,
    country: clip(raw.Country, 60) || null,
    phone: clip(raw.Phone, 40) || null,
  };
}

function isMockMode(opts = {}) {
  return opts.mock !== undefined ? Boolean(opts.mock) : process.env.NORTHWIND_MOCK === 'true';
}

async function fetchNorthwindCustomers(opts = {}) {
  const { mock, baseUrl, timeoutMs, fetchImpl } = resolveOptions(opts);
  const rawTop = Number(opts.top ?? 10);
  const top = Number.isInteger(rawTop) && rawTop >= 1 && rawTop <= 50 ? rawTop : 10;
  const rawSkip = Number(opts.skip ?? 0);
  const skip = Number.isInteger(rawSkip) && rawSkip >= 0 ? rawSkip : 0;
  const search = String(opts.search ?? '').trim();

  if (mock) {
    const q = search.toLowerCase();
    const filtered = q
      ? MOCK_CUSTOMERS.filter((c) =>
          `${c.CustomerID} ${c.CompanyName} ${c.ContactName} ${c.City} ${c.Country}`.toLowerCase().includes(q)
        )
      : [...MOCK_CUSTOMERS];
    return {
      source: 'mock',
      totalCount: filtered.length,
      items: filtered.slice(skip, skip + top).map(mapNorthwindCustomer),
    };
  }

  const parts = [
    `$select=${CUSTOMER_SELECT_FIELDS}`,
    '$orderby=CompanyName',
    '$count=true',
    `$top=${top}`,
    `$skip=${skip}`,
  ];
  if (search) {
    const escaped = search.replace(/'/g, "''");
    const encoded = encodeURIComponent(`contains(CompanyName,'${escaped}') or contains(City,'${escaped}') or contains(Country,'${escaped}')`);
    parts.push(`$filter=${encoded}`);
  }
  const url = `${baseUrl}Customers?${parts.join('&')}`;
  const payload = await fetchJson(url, { timeoutMs, fetchImpl });
  if (!payload || !Array.isArray(payload.value)) {
    throw new NorthwindError(502, 'Northwind Customers response is missing the OData value array.');
  }
  return {
    source: 'live',
    totalCount: Number(payload['@odata.count'] ?? payload.value.length),
    items: payload.value.map(mapNorthwindCustomer),
  };
}

module.exports = {
  DEFAULT_NORTHWIND_URL,
  DEFAULT_TIMEOUT_MS,
  MAX_NORTHWIND_ID,
  NorthwindError,
  isMockMode,
  mapNorthwindEmployee,
  mapNorthwindCustomer,
  buildSyntheticEmail,
  fetchNorthwindEmployees,
  fetchNorthwindEmployee,
  fetchNorthwindCustomers,
};
