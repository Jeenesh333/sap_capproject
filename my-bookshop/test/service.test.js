const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const initService = require('../srv/service');

function loadHandlers() {
  const handlers = { before: null, after: null };
  const mockSrv = {
    before(events, entity, fn) {
      handlers.before = fn;
    },
    after(event, entity, fn) {
      handlers.after = fn;
    },
  };
  return initService.call(mockSrv).then(() => handlers);
}

function makeReq(data) {
  const errors = [];
  return {
    data,
    errors,
    error(code, message) {
      errors.push({ code, message });
    },
  };
}

describe('my-bookshop CatalogService handlers', () => {
  it('rejects price of 0, negative price, and values below 0.50', async () => {
    const { before } = await loadHandlers();

    for (const badPrice of [0, -5, 0.49]) {
      const req = makeReq({ price: badPrice, stock: 10 });
      before(req);
      assert.equal(req.errors.length, 1);
      assert.equal(req.errors[0].code, 400);
    }

    const ok = makeReq({ price: 0.5, stock: 0 });
    before(ok);
    assert.equal(ok.errors.length, 0);
  });

  it('rejects negative stock and allows zero stock', async () => {
    const { before } = await loadHandlers();

    const bad = makeReq({ price: 12.99, stock: -1 });
    before(bad);
    assert.equal(bad.errors.length, 1);
    assert.equal(bad.errors[0].code, 400);

    const zero = makeReq({ price: 12.99, stock: 0 });
    before(zero);
    assert.equal(zero.errors.length, 0);
  });

  it('applies rounded 10% overstock discount without corrupting missing fields', async () => {
    const { after } = await loadHandlers();

    const full = { title: 'Big Book', author: 'Jane Doe', stock: 250, price: 24.99 };
    after(full);
    assert.equal(full.title, 'Big Book -- (Overstocked!)');
    assert.equal(full.author, 'Jane Doe (Bestselling Author)');
    assert.equal(full.price, 22.49);

    const partial = { stock: 250 };
    after(partial);
    assert.equal(partial.title, undefined);
    assert.equal(partial.author, undefined);
    assert.equal(partial.price, undefined);
  });
});
