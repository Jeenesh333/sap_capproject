#!/usr/bin/env node
/**
 * Zero-dependency stdio MCP (Model Context Protocol) server wrapping
 * the EMS SAP CAP OData V4 API for Claude Desktop / Claude Code.
 *
 * Environment variables:
 *   EMS_BASE_URL   Base URL of EmployeeService (default: http://localhost:4004/api/ems)
 *   EMS_USERNAME   Basic auth username for local dev (default: manager)
 *   EMS_PASSWORD   Basic auth password for local dev (default: manager)
 */
const readline = require('node:readline');

const { version: PKG_VERSION } = require('../package.json');

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'ems-cap-mcp', version: PKG_VERSION };

const TOOLS = [
  {
    name: 'get_leave_conflicts',
    description:
      'Summarize department-level overlapping Pending/Approved leave windows across 2+ non-terminated employees.',
    inputSchema: {
      type: 'object',
      properties: {
        daysAhead: {
          type: 'integer',
          minimum: 1,
          maximum: 365,
          description: 'Number of days ahead from today to inspect (default: 30).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_department_summary',
    description: 'Return headcount, active count, total payroll, average salary, budget, and utilization per department.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'get_leave_balance',
    description: 'Return annual leave allowance, approved used days, pending days, and remaining days for an employee.',
    inputSchema: {
      type: 'object',
      properties: {
        employeeId: { type: 'string', description: 'Employee business ID, e.g. EMP-1002.' },
        year: { type: 'integer', minimum: 2000, maximum: 2100, description: 'Calendar year (default: current UTC year).' },
      },
      required: ['employeeId'],
      additionalProperties: false,
    },
  },
];

function getConfig() {
  const baseUrl = (process.env.EMS_BASE_URL || 'http://localhost:4004/api/ems').replace(/\/+$/, '');
  const username = process.env.EMS_USERNAME ?? 'manager';
  const password = process.env.EMS_PASSWORD ?? 'manager';
  const timeoutMs = Number(process.env.EMS_TIMEOUT_MS) || 15000;
  return {
    baseUrl,
    timeoutMs,
    authHeader: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`,
  };
}

async function callEms(path) {
  const { baseUrl, authHeader, timeoutMs } = getConfig();
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { Authorization: authHeader, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) {
    let detail = text;
    try {
      const parsed = JSON.parse(text);
      detail = parsed?.error?.message || text;
    } catch {
      // keep raw text
    }
    throw new Error(`HTTP ${res.status}: ${detail}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON from EMS (HTTP ${res.status})`);
  }
}

function invalidParams(message) {
  const err = new Error(message);
  err.rpcCode = -32602;
  return err;
}

function assertPlainObject(value, label) {
  if (value === undefined) return {};
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw invalidParams(`${label} must be a JSON object.`);
  }
  return value;
}

function assertAllowedKeys(args, allowed) {
  for (const key of Object.keys(args)) {
    if (!allowed.includes(key)) {
      throw invalidParams(`Unexpected argument: ${key}`);
    }
  }
}

async function runTool(name, rawArgs) {
  const args = assertPlainObject(rawArgs, 'arguments');

  switch (name) {
    case 'get_leave_conflicts': {
      assertAllowedKeys(args, ['daysAhead']);
      const daysAhead = args.daysAhead ?? 30;
      if (!Number.isInteger(daysAhead) || daysAhead < 1 || daysAhead > 365) {
        throw invalidParams('daysAhead must be an integer between 1 and 365.');
      }
      const data = await callEms(`/leaveConflictsSummary(daysAhead=${encodeURIComponent(String(daysAhead))})`);
      return data.value ?? data;
    }
    case 'get_department_summary': {
      assertAllowedKeys(args, []);
      const data = await callEms('/departmentSummary()');
      return data.value ?? data;
    }
    case 'get_leave_balance': {
      assertAllowedKeys(args, ['employeeId', 'year']);
      if (typeof args.employeeId !== 'string' || !args.employeeId.trim()) {
        throw invalidParams('employeeId must be a non-empty string.');
      }
      const year = args.year ?? new Date().getUTCFullYear();
      if (!Number.isInteger(year) || year < 2000 || year > 2100) {
        throw invalidParams('year must be an integer between 2000 and 2100.');
      }
      const safeId = encodeURIComponent(args.employeeId.trim().replace(/'/g, "''"));
      return callEms(`/employeeLeaveBalance(employeeId='${safeId}',year=${encodeURIComponent(String(year))})`);
    }
    default:
      throw invalidParams(`Unknown tool: ${name}`);
  }
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function sendError(id, code, message) {
  send({ jsonrpc: '2.0', id, error: { code, message } });
}

async function handleRequest(msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return sendError(null, -32600, 'Invalid Request');
  }
  const { id, method, params } = msg;

  // Notifications must omit `id` and expect no response
  if (id === undefined) return;
  if (id === null || (typeof id !== 'string' && typeof id !== 'number')) {
    return sendError(null, -32600, 'Invalid Request');
  }

  try {
    switch (method) {
      case 'initialize':
        return send({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: SERVER_INFO,
          },
        });
      case 'ping':
        return send({ jsonrpc: '2.0', id, result: {} });
      case 'tools/list':
        return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      case 'tools/call': {
        const toolName = params?.name;
        const args = params?.arguments;
        try {
          const result = await runTool(toolName, args);
          return send({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
            },
          });
        } catch (err) {
          if (err.rpcCode === -32602) return sendError(id, -32602, err.message);
          return send({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: err.message }],
            },
          });
        }
      }
      default:
        return sendError(id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    return sendError(id, -32603, err.message || 'Internal error');
  }
}

function main() {
  process.stdout.on('error', (err) => {
    if (err.code === 'EPIPE') process.exit(0);
    throw err;
  });
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      return sendError(null, -32700, 'Parse error');
    }
    void handleRequest(msg);
  });
}

if (require.main === module) {
  main();
}

module.exports = { TOOLS, runTool, handleRequest };
