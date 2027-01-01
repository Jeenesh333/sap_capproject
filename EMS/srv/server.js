const crypto = require('node:crypto');
const cds = require('@sap/cds');

const SAFE_CORRELATION_ID_RE = /^[A-Za-z0-9._-]{1,64}$/;

cds.on('bootstrap', (app) => {
  // Attach safe X-Correlation-ID for end-to-end request tracing (SAP BTP CF / Kibana / Cloud Logging)
  app.use((req, res, next) => {
    const incoming = req.get('x-correlation-id');
    const correlationId = incoming && SAFE_CORRELATION_ID_RE.test(incoming)
      ? incoming
      : crypto.randomUUID();
    req.correlationId = correlationId;
    res.setHeader('X-Correlation-ID', correlationId);
    next();
  });

  // DB readiness probe for Cloud Foundry HTTP health checks (complements CAP's built-in /health)
  app.get('/health/ready', async (req, res) => {
    try {
      const db = cds.db || (await cds.connect.to('db'));
      await db.run(SELECT.one.from('ems.Departments').columns('ID'));
      res.status(200).json({ status: 'UP', db: 'UP', service: 'ems' });
    } catch (err) {
      cds.log('health').warn('Readiness probe failed', { correlationId: req.correlationId, error: err?.message });
      res.status(503).json({ status: 'DOWN', db: 'DOWN', service: 'ems' });
    }
  });
});

module.exports = cds.server;
