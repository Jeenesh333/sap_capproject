const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const cds = require('@sap/cds');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const MCP_SCRIPT = path.join(PROJECT_ROOT, 'mcp', 'server.js');

function startMcpClient(env) {
  const child = spawn(process.execPath, [MCP_SCRIPT], {
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const pending = new Map();
  const rawLines = [];
  let nextId = 1;

  const rl = readline.createInterface({ input: child.stdout });
  rl.on('line', (line) => {
    rawLines.push(line);
    const msg = JSON.parse(line);
    if (msg.id !== undefined && msg.id !== null && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });

  return {
    child,
    rawLines,
    send(method, params) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`MCP request timed out: ${method}`));
        }, 5000);
        pending.set(id, (msg) => {
          clearTimeout(timer);
          resolve(msg);
        });
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      });
    },
    sendRaw(rawLine) {
      child.stdin.write(rawLine + '\n');
    },
    notify(method, params) {
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
    },
    close() {
      child.stdin.end();
      return new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once('exit', resolve);
      });
    },
  };
}

function waitForLineCount(client, count) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      if (client.rawLines.length >= count) return resolve();
      if (Date.now() - start > 3000) return reject(new Error(`Timed out waiting for ${count} stdout lines (got ${client.rawLines.length})`));
      setTimeout(check, 20);
    };
    check();
  });
}

describe('EMS stdio MCP server', () => {
  let server;
  let mcp;

  before(async () => {
    process.chdir(PROJECT_ROOT);
    cds.root = PROJECT_ROOT;
    cds.env.server.shutdown_on_uncaught_errors = false;
    cds.env.requires.db = { kind: 'sqlite', credentials: { url: ':memory:' } };
    cds.db = await cds.deploy('*').to('db', { silent: true });
    server = await cds.server({ port: 0, root: PROJECT_ROOT });
    const port = server.address().port;

    mcp = startMcpClient({
      EMS_BASE_URL: `http://127.0.0.1:${port}/api/ems`,
      EMS_USERNAME: 'manager',
      EMS_PASSWORD: 'manager',
    });
  });

  after(async () => {
    if (mcp) await mcp.close();
    if (server) await new Promise((resolve) => server.close(resolve));
    if (cds.db?.disconnect) await cds.db.disconnect();
  });

  it('responds to initialize, emits nothing for notifications/initialized, and answers ping', async () => {
    const init = await mcp.send('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0' },
    });
    assert.equal(init.result.protocolVersion, '2024-11-05');
    assert.equal(init.result.serverInfo.name, 'ems-cap-mcp');
    assert.ok(init.result.capabilities.tools);

    const beforeNotify = mcp.rawLines.length;
    mcp.notify('notifications/initialized');
    const ping = await mcp.send('ping');
    assert.deepEqual(ping.result, {});
    // Exactly one new stdout line (the ping response; zero from notification)
    assert.equal(mcp.rawLines.length, beforeNotify + 1);
  });

  it('lists the three read-only EMS MCP tools', async () => {
    const res = await mcp.send('tools/list');
    const names = res.result.tools.map((t) => t.name).sort();
    assert.deepEqual(names, ['get_department_summary', 'get_leave_balance', 'get_leave_conflicts']);
  });

  it('executes live EMS calls through tools/call and handles errors safely', async () => {
    const summaryRes = await mcp.send('tools/call', { name: 'get_department_summary', arguments: {} });
    assert.equal(summaryRes.result.isError, undefined);
    const summary = JSON.parse(summaryRes.result.content[0].text);
    assert.ok(summary.some((d) => d.departmentCode === 'ENG'));

    const balanceRes = await mcp.send('tools/call', {
      name: 'get_leave_balance',
      arguments: { employeeId: 'EMP-1002', year: 2026 },
    });
    assert.equal(balanceRes.result.isError, undefined);
    const balance = JSON.parse(balanceRes.result.content[0].text);
    assert.equal(balance.employeeId, 'EMP-1002');
    assert.equal(balance.annualAllowance, 20);

    // Single quote must be OData-escaped -> server returns 404 (not 400 syntax error)
    const quotedRes = await mcp.send('tools/call', {
      name: 'get_leave_balance',
      arguments: { employeeId: "EMP'BAD", year: 2026 },
    });
    assert.equal(quotedRes.result.isError, true);
    assert.match(quotedRes.result.content[0].text, /404/);

    const conflictsRes = await mcp.send('tools/call', {
      name: 'get_leave_conflicts',
      arguments: { daysAhead: 14 },
    });
    assert.equal(conflictsRes.result.isError, undefined);
    assert.ok(Array.isArray(JSON.parse(conflictsRes.result.content[0].text)));

    const badDays = await mcp.send('tools/call', { name: 'get_leave_conflicts', arguments: { daysAhead: 0 } });
    assert.equal(badDays.error.code, -32602);

    const extraKey = await mcp.send('tools/call', { name: 'get_department_summary', arguments: { extra: true } });
    assert.equal(extraKey.error.code, -32602);

    const nonObjectArgs = await mcp.send('tools/call', { name: 'get_department_summary', arguments: 'bad' });
    assert.equal(nonObjectArgs.error.code, -32602);

    const unknownTool = await mcp.send('tools/call', { name: 'does_not_exist', arguments: {} });
    assert.equal(unknownTool.error.code, -32602);

    const unknownMethod = await mcp.send('unknown/method');
    assert.equal(unknownMethod.error.code, -32601);
  });

  it('rejects malformed JSON (-32700) and invalid JSON-RPC envelopes (-32600)', async () => {
    const startCount = mcp.rawLines.length;
    mcp.sendRaw('{bad json');
    mcp.sendRaw('[]');
    mcp.sendRaw(JSON.stringify({ id: null, method: 'ping' }));
    await waitForLineCount(mcp, startCount + 3);

    const err1 = JSON.parse(mcp.rawLines[startCount]);
    const err2 = JSON.parse(mcp.rawLines[startCount + 1]);
    const err3 = JSON.parse(mcp.rawLines[startCount + 2]);
    assert.equal(err1.error.code, -32700);
    assert.equal(err2.error.code, -32600);
    assert.equal(err3.error.code, -32600);
  });
});
