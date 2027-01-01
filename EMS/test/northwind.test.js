const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_NORTHWIND_URL,
  NorthwindError,
  mapNorthwindEmployee,
  buildSyntheticEmail,
  fetchNorthwindEmployees,
  fetchNorthwindEmployee,
  fetchNorthwindCustomers,
  mapNorthwindCustomer,
} = require('../srv/lib/northwind');

describe('EMS srv/lib/northwind', () => {
  it('maps Northwind employee fields and normalizes HireDate', () => {
    const mapped = mapNorthwindEmployee({
      EmployeeID: 1,
      FirstName: 'Nancy',
      LastName: 'Davolio',
      Title: 'Sales Representative',
      HireDate: '1992-05-01T00:00:00Z',
      City: 'Seattle',
      Country: 'USA',
    });

    assert.deepEqual(mapped, {
      northwindId: 1,
      firstName: 'Nancy',
      lastName: 'Davolio',
      fullName: 'Nancy Davolio',
      title: 'Sales Representative',
      hireDate: '1992-05-01',
      city: 'Seattle',
      country: 'USA',
    });
  });

  it('builds sanitized synthetic @example.com emails within 120 characters', () => {
    assert.equal(
      buildSyntheticEmail({ northwindId: 7, firstName: "O'Connor", lastName: 'De La Cruz' }),
      'oconnor.delacruz.nw7@example.com'
    );
    const longEmail = buildSyntheticEmail({
      northwindId: 99,
      firstName: 'A'.repeat(90),
      lastName: 'B'.repeat(90),
    });
    assert.ok(longEmail.length <= 120);
    assert.ok(longEmail.endsWith('.nw99@example.com'));
  });

  it('returns deterministic fixture rows when mock=true without calling fetch', async () => {
    let called = false;
    const rows = await fetchNorthwindEmployees({
      mock: true,
      fetchImpl: async () => {
        called = true;
        throw new Error('should not be called');
      },
    });
    assert.equal(called, false);
    assert.ok(rows.length >= 3);
    assert.equal(rows[0].northwindId, 1);
    assert.equal(rows[0].fullName, 'Nancy Davolio');

    const one = await fetchNorthwindEmployee(2, { mock: true });
    assert.equal(one.northwindId, 2);
    assert.equal(one.lastName, 'Fuller');

    await assert.rejects(
      () => fetchNorthwindEmployee(999, { mock: true }),
      (err) => err instanceof NorthwindError && err.status === 404
    );
  });

  it('rejects invalid northwindId values with HTTP 400', async () => {
    for (const badId of [0, -5, 1.5, '1e2', '1.0', 'abc', false, true, null, undefined, 10000000000000]) {
      await assert.rejects(
        () => fetchNorthwindEmployee(badId, { mock: true }),
        (err) => err instanceof NorthwindError && err.status === 400
      );
    }
  });

  it('rejects malformed, boolean, zero, negative, or oversized EmployeeID in mapNorthwindEmployee', () => {
    for (const badId of [null, undefined, '', 0, -1, false, true, '1e2', 'abc', 10000000000000]) {
      assert.throws(
        () => mapNorthwindEmployee({ EmployeeID: badId, FirstName: 'A', LastName: 'B' }),
        (err) => err instanceof NorthwindError && err.status === 502
      );
    }
  });

  it('calls the expected OData V4 list URL and maps the response', async () => {
    let capturedUrl;
    const rows = await fetchNorthwindEmployees({
      baseUrl: DEFAULT_NORTHWIND_URL,
      mock: false,
      fetchImpl: async (url) => {
        capturedUrl = String(url);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            value: [
              {
                EmployeeID: 3,
                FirstName: 'Janet',
                LastName: 'Leverling',
                Title: 'Sales Representative',
                HireDate: '1992-04-01T00:00:00Z',
                City: 'Kirkland',
                Country: 'USA',
              },
            ],
          }),
        };
      },
    });

    assert.equal(
      capturedUrl,
      'https://services.odata.org/V4/Northwind/Northwind.svc/Employees?$select=EmployeeID,FirstName,LastName,Title,HireDate,City,Country&$orderby=EmployeeID'
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].hireDate, '1992-04-01');
  });

  it('maps live single employee fetch 404 to NorthwindError(404)', async () => {
    await assert.rejects(
      () =>
        fetchNorthwindEmployee(42, {
          mock: false,
          fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({}) }),
        }),
      (err) => err instanceof NorthwindError && err.status === 404
    );
  });

  it('throws NorthwindError(502) on upstream errors, malformed payloads, network failure, and timeout', async () => {
    await assert.rejects(
      () =>
        fetchNorthwindEmployees({
          mock: false,
          fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }),
        }),
      (err) => err instanceof NorthwindError && err.status === 502
    );

    await assert.rejects(
      () =>
        fetchNorthwindEmployees({
          mock: false,
          fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({}) }),
        }),
      (err) => err instanceof NorthwindError && err.status === 502
    );

    await assert.rejects(
      () =>
        fetchNorthwindEmployees({
          mock: false,
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            json: async () => {
              throw new SyntaxError('Unexpected token <');
            },
          }),
        }),
      (err) => err instanceof NorthwindError && err.status === 502
    );

    await assert.rejects(
      () =>
        fetchNorthwindEmployees({
          mock: false,
          fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ notValue: [] }) }),
        }),
      (err) => err instanceof NorthwindError && err.status === 502
    );

    await assert.rejects(
      () =>
        fetchNorthwindEmployees({
          mock: false,
          fetchImpl: async () => {
            throw new Error('ECONNREFUSED');
          },
        }),
      (err) => err instanceof NorthwindError && err.status === 502
    );

    await assert.rejects(
      () =>
        fetchNorthwindEmployees({
          mock: false,
          timeoutMs: 15,
          fetchImpl: (_url, { signal }) =>
            new Promise((_resolve, reject) => {
              signal.addEventListener('abort', () => {
                const abortErr = new Error('aborted');
                abortErr.name = 'AbortError';
                reject(abortErr);
              });
            }),
        }),
      (err) => err instanceof NorthwindError && err.status === 502 && /timed out/i.test(err.message)
    );
  });

  it('fetches, filters, and paginates Northwind customers in mock and live modes', async () => {
    const mocked = await fetchNorthwindCustomers({ mock: true, top: 2, skip: 0, search: '' });
    assert.equal(mocked.source, 'mock');
    assert.equal(mocked.totalCount, 4);
    assert.equal(mocked.items.length, 2);

    const filtered = await fetchNorthwindCustomers({ mock: true, search: 'berlin' });
    assert.equal(filtered.totalCount, 1);
    assert.equal(filtered.items[0].customerId, 'ALFKI');

    let capturedUrl;
    const live = await fetchNorthwindCustomers({
      mock: false,
      top: 5,
      skip: 10,
      search: "O'Hara",
      fetchImpl: async (url) => {
        capturedUrl = String(url);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            '@odata.count': 91,
            value: [{ CustomerID: 'ALFKI', CompanyName: 'Alfreds', ContactName: 'Maria', City: 'Berlin', Country: 'Germany', Phone: '030' }],
          }),
        };
      },
    });
    assert.equal(live.source, 'live');
    assert.equal(live.totalCount, 91);
    assert.match(capturedUrl, /\$top=5/);
    assert.match(capturedUrl, /\$skip=10/);
    assert.match(capturedUrl, /O''Hara/);
    assert.throws(() => mapNorthwindCustomer({}), (err) => err instanceof NorthwindError && err.status === 502);
  });
});
